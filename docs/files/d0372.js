// 第 107 轮前期分析：原始 STL 在「吸盘位」「夹爪位」两处的真实几何
// 目的：搞清楚台面在两处到底是「坑」还是「通孔」，坑多深、口多大、中央有没有孔
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '../../../..');
const SRC = path.join(ROOT, 'models/plate_src.stl');
const S = 2.386016545956327e-3, SZ0 = 445.6414490;
const OX = -0.9413, OY = 1.6502, OZ = 0.6526;
const toW = (x, y, z) => [OX + x * S, OY + y * S, OZ + (z - SZ0) * S];

const buf = fs.readFileSync(SRC);
const nTri = buf.readUInt32LE(80);
const TRIS = [];
let off = 84;
for (let i = 0; i < nTri; i++) {
  off += 12;
  const t = [];
  for (let k = 0; k < 3; k++) t.push(toW(buf.readFloatLE(off + k * 12), buf.readFloatLE(off + k * 12 + 4), buf.readFloatLE(off + k * 12 + 8)));
  off += 36 + 2;
  TRIS.push(t);
}
const mm = v => (v - OY) / S;      // 世界 y → 台面 mm（以 STL y=0 为基准）

function map(name, x0, x1, z0, z1, cell) {
  const nx = Math.ceil((x1 - x0) / cell), nz = Math.ceil((z1 - z0) / cell);
  const H = new Float32Array(nx * nz).fill(-1e9);
  for (const t of TRIS) {
    for (let i = 0; i < nx; i++) { /* noop */ }
  }
  // 逐三角形填充包围的格子（triangle raster 粗版：取三角形 bbox 内格子，用重心坐标判内）
  for (const t of TRIS) {
    const ax = t[0][0], ay = t[0][1], az = t[0][2];
    const bx = t[1][0], by = t[1][1], bz = t[1][2];
    const cx = t[2][0], cy = t[2][1], cz = t[2][2];
    const tminx = Math.min(ax, bx, cx), tmaxx = Math.max(ax, bx, cx);
    const tminz = Math.min(az, bz, cz), tmaxz = Math.max(az, bz, cz);
    if (tmaxx < x0 || tminx > x1 || tmaxz < z0 || tminz > z1) continue;
    const i0 = Math.max(0, Math.floor((tminx - x0) / cell)), i1 = Math.min(nx - 1, Math.floor((tmaxx - x0) / cell));
    const k0 = Math.max(0, Math.floor((tminz - z0) / cell)), k1 = Math.min(nz - 1, Math.floor((tmaxz - z0) / cell));
    const den = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
    if (Math.abs(den) < 1e-14) continue;
    for (let i = i0; i <= i1; i++) for (let k = k0; k <= k1; k++) {
      const px = x0 + (i + 0.5) * cell, pz = z0 + (k + 0.5) * cell;
      const w1 = ((bz - cz) * (px - cx) + (cx - bx) * (pz - cz)) / den;
      const w2 = ((cz - az) * (px - cx) + (ax - cx) * (pz - cz)) / den;
      const w3 = 1 - w1 - w2;
      if (w1 < -1e-6 || w2 < -1e-6 || w3 < -1e-6) continue;
      const y = w1 * ay + w2 * by + w3 * cy;
      const idx = k * nx + i;
      if (y > H[idx]) H[idx] = y;
    }
  }
  console.log('\n=== ' + name + '  x ' + x0.toFixed(3) + '~' + x1.toFixed(3) + '  z ' + z0.toFixed(3) + '~' + z1.toFixed(3) + '  格 ' + (cell / S).toFixed(1) + ' mm ===');
  // 图例
  const rows = [];
  for (let k = nz - 1; k >= 0; k--) {          // z 小在上、大在下（俯视：+z 朝下打印）
    let line = '';
    for (let i = 0; i < nx; i++) {
      const y = H[k * nx + i];
      if (y < -1e8) { line += '?'; continue; }
      const v = mm(y);
      if (v >= 200.0) line += '#';
      else if (v >= 195) line += '*';
      else if (v >= 180) line += '=';
      else if (v >= 160) line += '-';
      else if (v >= 120) line += ':';
      else if (v >= 60) line += '.';
      else if (v >= 0) line += ',';
      else if (v >= -60) line += '_';
      else line += ' ';
    }
    rows.push(line);
  }
  // 打印时每行前面标 z
  for (let r = 0; r < rows.length; r++) {
    const k = nz - 1 - r;
    const zv = z0 + (k + 0.5) * cell;
    console.log('z ' + zv.toFixed(3) + ' |' + rows[r] + '|');
  }
  console.log('图例: # ≥200mm(台面上/固定盘)  * 195-200  = 180-195(台板本体)  - 160-180  : 120-160  . 60-120  , 0-60  _ -60~0  ? 无面');
  return H;
}

// 台面本体顶 2.1202 → mm 197.06；台板底 2.0797 → mm 180.0；固定盘顶 2.1278 → mm 200.4
map('吸盘位', -0.600, -0.290, 0.780, 0.960, 0.002);
map('夹爪位', -0.300, -0.110, 0.790, 1.050, 0.002);
