/* 第 111 轮：右侧空位精细地形（ASCII + 数值）
 * 逐格取柱内最高面 y，用阶梯字符打印，直观看 U 形槽 / 中央岛 / 定位销
 */
const fs = require('fs');
const path = require('path');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const STL = path.join(ROOT, 'models/plane_src.stl');

const buf = fs.readFileSync(STL);
const nTri = buf.readUInt32LE(80);
const T = new Float32Array(nTri * 9);
{
  let off = 84;
  for (let i = 0; i < nTri; i++) {
    off += 12;
    for (let k = 0; k < 9; k++) T[i * 9 + k] = buf.readFloatLE(off + k * 4);
    off += 38;
  }
}
const CELL = 2.0, B = new Map(), key = (i, k) => i * 10000 + k;
for (let i = 0; i < nTri; i++) {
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
  if (!l) return NaN;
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
  return best;
}

const TOP = 1078.365;
const X0 = 262, X1 = 356, Z0 = 474, Z1 = 596, STEP = 2;
const rows = [];
for (let z = Z0; z <= Z1; z += STEP) {
  const r = [];
  for (let x = X0; x <= X1; x += STEP) r.push(topY(x, z) - TOP);
  rows.push(r);
}
const chars = ' .:-=+*#%@';
const put = v => Number.isNaN(v) ? '?' : chars[Math.max(0, Math.min(9, Math.round((v + 14) / 15 * 9)))];

console.log('右位地形（x ' + X0 + '→' + X1 + '，z ' + Z0 + '→' + Z1 + '，步长 ' + STEP + 'mm）');
console.log('图例：空格≈台面(0)  . −1.7  : −3.3  - −5  = −6.7  + −8.3  * −10  # −11.7  % −13');
console.log('     ' + Array.from({ length: rows[0].length }, (_, i) => (X0 + i * STEP) % 20 === 0 ? '|' : ' ').join(''));
for (let j = 0; j < rows.length; j++) {
  const z = Z0 + j * STEP;
  console.log(String(z).padStart(4) + ' ' + rows[j].map(put).join(''));
}

// 统计：每个 z 行的 x 范围（凹陷 < -2）
console.log('\n=== 逐行凹陷 x 范围（阈值 −2mm）===');
for (let j = 0; j < rows.length; j++) {
  const z = Z0 + j * STEP;
  const idx = rows[j].map((v, i) => [v, X0 + i * STEP]).filter(([v]) => !Number.isNaN(v) && v < -2);
  if (!idx.length) { console.log(z.toFixed(0).padStart(4) + '  （无）'); continue; }
  const xs = idx.map(p => p[1]);
  console.log(z.toFixed(0).padStart(4) + '  x ' + Math.min(...xs) + ' ~ ' + Math.max(...xs) + '   最低 ' + Math.min(...idx.map(p => p[0])).toFixed(1));
}
