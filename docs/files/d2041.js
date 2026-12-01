// 第 108 轮：STL 局部体素图（看两处目标零件的真实形状与标高）
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../../../..');
const SRC = path.join(ROOT, 'models/plate_src.stl');
const S = 2.386016545956327e-3, SZ0 = 445.6414490, OX = -0.9413, OY = 1.6502, OZ = 0.6526;
const toW = (x, y, z) => [OX + x * S, OY + y * S, OZ + (z - SZ0) * S];
const buf = fs.readFileSync(SRC), n = buf.readUInt32LE(80);
const T = [];
let off = 84;
for (let i = 0; i < n; i++) {
  off += 12;
  const t = [];
  for (let k = 0; k < 3; k++) t.push(toW(buf.readFloatLE(off + k * 12), buf.readFloatLE(off + k * 12 + 4), buf.readFloatLE(off + k * 12 + 8)));
  off += 38;
  T.push(t);
}
const TOP = 2.1202, mm = y => (y - TOP) / S;

function vox(box, step, label) {
  const nx = Math.ceil((box.x1 - box.x0) / step), nz = Math.ceil((box.z1 - box.z0) / step), ny = Math.ceil((box.y1 - box.y0) / step);
  const g = new Uint8Array(nx * nz * ny);
  let cnt = 0, mn = [9, 9, 9], mx = [-9, -9, -9];
  for (const t of T) {
    const cx = (t[0][0] + t[1][0] + t[2][0]) / 3, cy = (t[0][1] + t[1][1] + t[2][1]) / 3, cz = (t[0][2] + t[1][2] + t[2][2]) / 3;
    if (cx < box.x0 || cx > box.x1 || cy < box.y0 || cy > box.y1 || cz < box.z0 || cz > box.z1) continue;
    cnt++;
    for (const p of t) for (let a = 0; a < 3; a++) { mn[a] = Math.min(mn[a], p[a]); mx[a] = Math.max(mx[a], p[a]); }
    const i = Math.min(nx - 1, Math.floor((cx - box.x0) / step)), j = Math.min(nz - 1, Math.floor((cz - box.z0) / step)), k = Math.min(ny - 1, Math.floor((cy - box.y0) / step));
    g[(k * nz + j) * nx + i] = 1;
  }
  console.log('\n==== ' + label + '  三角形 ' + cnt);
  if (!cnt) return;
  console.log('  包围盒 x ' + mn[0].toFixed(4) + '~' + mx[0].toFixed(4) + '  y ' + mm(mn[1]).toFixed(1) + '~' + mm(mx[1]).toFixed(1)
    + ' mm  z ' + mn[2].toFixed(4) + '~' + mx[2].toFixed(4));
  // 每层（y）打印一张 x-z 图
  for (let k = ny - 1; k >= 0; k--) {
    let used = 0, rows = [];
    for (let j = nz - 1; j >= 0; j--) {
      let line = '';
      for (let i = 0; i < nx; i++) { const v = g[(k * nz + j) * nx + i]; line += v ? '#' : '.'; if (v) used++; }
      rows.push(line);
    }
    if (!used) continue;
    const ymm = (mm(box.y0 + (k + 0.5) * step)).toFixed(1);
    console.log('  y=' + ymm + 'mm (' + used + ')   x→  ' + (box.x0).toFixed(3) + ' .. ' + (box.x1).toFixed(3) + '   z↓ ' + (box.z1).toFixed(3) + ' .. ' + (box.z0).toFixed(3));
    for (const r of rows) console.log('    ' + r);
  }
}

const A = JSON.parse(process.argv[2] || '[]');
for (const a of A) vox(a.box, a.step || 0.004, a.label);
