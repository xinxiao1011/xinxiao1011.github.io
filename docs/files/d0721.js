/* 第 112 轮：中间空位 1mm 高度图（最高面相对台面），输出 JSON + ASCII */
const fs = require('fs');
const path = require('path');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const buf = fs.readFileSync(path.join(ROOT, 'models/plane_src.stl'));
const n = buf.readUInt32LE(80);
const T = new Float32Array(n * 9);
{ let off = 84; for (let i = 0; i < n; i++) { off += 12; for (let k = 0; k < 9; k++) T[i * 9 + k] = buf.readFloatLE(off + k * 4); off += 38; } }
const CELL = 1.0, B = new Map(), key = (i, k) => i * 1000000 + k;
for (let i = 0; i < n; i++) {
  const o = i * 9;
  const xs = [T[o], T[o + 3], T[o + 6]], zs = [T[o + 2], T[o + 5], T[o + 8]];
  const i0 = Math.floor(Math.min(...xs) / CELL), i1 = Math.floor(Math.max(...xs) / CELL);
  const k0 = Math.floor(Math.min(...zs) / CELL), k1 = Math.floor(Math.max(...zs) / CELL);
  for (let a = i0; a <= i1; a++) for (let b = k0; b <= k1; b++) {
    const kk = key(a, b); let l = B.get(kk); if (!l) { l = []; B.set(kk, l); } l.push(i);
  }
}
function allY(x, z) {
  const l = B.get(key(Math.floor(x / CELL), Math.floor(z / CELL)));
  if (!l) return [];
  const ys = [];
  for (const i of l) {
    const o = i * 9;
    const ax = T[o], ay = T[o + 1], az = T[o + 2];
    const bx = T[o + 3], by = T[o + 4], bz = T[o + 5];
    const cx = T[o + 6], cy = T[o + 7], cz = T[o + 8];
    const den = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
    if (Math.abs(den) < 1e-12) continue;
    const w1 = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / den;
    const w2 = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / den;
    const w3 = 1 - w1 - w2;
    if (w1 < -1e-9 || w2 < -1e-9 || w3 < -1e-9) continue;
    ys.push(w1 * ay + w2 * by + w3 * cy);
  }
  return ys;
}
const TOP = 1078.365;
const X0 = 176, X1 = 244, Z0 = 484, Z1 = 590, ST = 1;
const rows = [], zs = [];
for (let z = Z0; z <= Z1; z += ST) {
  const row = [];
  for (let x = X0; x <= X1; x += ST) {
    const ys = allY(x, z);
    row.push(ys.length ? +(Math.max(...ys) - TOP).toFixed(2) : -999);
  }
  rows.push(row); zs.push(z);
}
const out = { x0: X0, z0: Z0, step: ST, top: TOP, zs, rows };
fs.writeFileSync(path.join(__dirname, 'hmap_mid.json'), JSON.stringify(out));

// ASCII（每 2mm 取一格）
console.log('=== 中间空位 1mm 高度图（每 2mm 抽 1 格；数值 = 最高面相对台面 mm 的负值/2）===');
console.log('图例：X=贯穿（无面）  0=台面级  1=-2  2=-4  3=-6  4=-8  5=-10  6=-12  7=-14  8=-16');
console.log('     ' + Array.from({ length: 69 }, (_, i) => (X0 + i * 2) % 10 === 0 ? '|' : ' ').join(''));
for (let j = 0; j < rows.length; j += 2) {
  let line = '';
  for (let i = 0; i < rows[j].length; i += 2) {
    const v = rows[j][i];
    line += v === -999 ? 'X' : String(Math.min(9, Math.max(0, Math.round(-v / 2))));
  }
  const z = zs[j];
  console.log(String(z).padStart(4) + ' ' + line + (z % 10 === 0 ? '  z' + z : ''));
}
console.log('\n(x 从 ' + X0 + ' 起，每字符 2mm；上表每行含 35 格 = 70mm）');
