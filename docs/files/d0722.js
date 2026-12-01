/* 第 113 轮：最左空位 1mm 高度图（只画「最高面」相对台面的高度）
 * 字符：0..9 = 0 ~ −9 mm（每 1mm 一档）；a=-10 b=-11 c=-12 d=-13 e=-14 f=-15 g=-16
 *       ' ' = 该点无面（完全贯穿）
 */
const fs = require('fs');
const path = require('path');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const buf = fs.readFileSync(path.join(ROOT, 'models/plane_src.stl'));
const n = buf.readUInt32LE(80);
const T = new Float32Array(n * 9);
{ let off = 84; for (let i = 0; i < n; i++) { off += 12; for (let k = 0; k < 9; k++) T[i * 9 + k] = buf.readFloatLE(off + k * 4); off += 38; } }

const CELL = 1.0, B = new Map(), key = (i, k) => i * 200000 + k;
for (let i = 0; i < n; i++) {
  const o = i * 9;
  const xs = [T[o], T[o + 3], T[o + 6]], zs = [T[o + 2], T[o + 5], T[o + 8]];
  const i0 = Math.floor(Math.min(...xs) / CELL), i1 = Math.floor(Math.max(...xs) / CELL);
  const k0 = Math.floor(Math.min(...zs) / CELL), k1 = Math.floor(Math.max(...zs) / CELL);
  for (let a = i0; a <= i1; a++) for (let b = k0; b <= k1; b++) {
    const kk = key(a, b); let l = B.get(kk); if (!l) { l = []; B.set(kk, l); } l.push(i);
  }
}
function topY(x, z) {
  const l = B.get(key(Math.floor(x / CELL), Math.floor(z / CELL)));
  if (!l) return null;
  let best = -1e9;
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
    const y = w1 * ay + w2 * by + w3 * cy;
    if (y > best) best = y;
  }
  return best > -1e8 ? best : null;
}
const TOP = 1078.365;
const CH = '0123456789abcdefgh';
const X0 = 28, X1 = 112, Z0 = 476, Z1 = 600;
console.log('=== 最左空位高度图（每行 1 mm，每列 1 mm）x ' + X0 + '→' + X1 + '  z ' + Z0 + '→' + Z1 + ' ===');
console.log('      ' + Array.from({ length: X1 - X0 + 1 }, (_, i) => (X0 + i) % 10 === 0 ? String(Math.floor((X0 + i) / 10) % 10) : '.').join(''));
for (let z = Z0; z <= Z1; z += 1) {
  let line = '';
  for (let x = X0; x <= X1; x += 1) {
    const y = topY(x, z);
    if (y === null) { line += ' '; continue; }
    const rel = (y - TOP) / 1;
    const k = Math.round(-rel);
    line += k <= 0 ? '0' : (CH[k] || 'h');
  }
  console.log(String(z).padStart(4) + '  ' + line);
}
