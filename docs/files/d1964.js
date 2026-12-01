/* 第 113 轮：末端放置台「最左边空位」地形 —— 竖直射线柱状剖面 + 通行图
 * 与第 112 轮同一套方法（源件局部 mm 坐标，TOP = 1078.365）
 */
const fs = require('fs');
const path = require('path');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const buf = fs.readFileSync(path.join(ROOT, 'models/plane_src.stl'));
const n = buf.readUInt32LE(80);
const T = new Float32Array(n * 9);
{ let off = 84; for (let i = 0; i < n; i++) { off += 12; for (let k = 0; k < 9; k++) T[i * 9 + k] = buf.readFloatLE(off + k * 4); off += 38; } }

const CELL = 2.0, B = new Map(), key = (i, k) => i * 100000 + k;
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
const X0 = 24, X1 = 124, Z0 = 472, Z1 = 602, ST = 2;
console.log('=== 最左空位地形（x ' + X0 + '→' + X1 + '，z ' + Z0 + '→' + Z1 + '，步长 ' + ST + ' mm）===');
console.log('图例：o 完全贯穿   . 只有台板上下两面（实心 −17）   n 少量面（销/局部）');
console.log('     0 = 台面级(0~−2)  2 = −2~−4 … 8 = −16~−17');
console.log('     ' + Array.from({ length: Math.floor((X1 - X0) / ST) + 1 }, (_, i) => (X0 + i * ST) % 10 === 0 ? '|' : ' ').join(''));
for (let z = Z0; z <= Z1; z += ST) {
  let line = '';
  for (let x = X0; x <= X1; x += ST) {
    const ys = allY(x, z);
    if (!ys.length) { line += 'o'; continue; }
    const mx = Math.max(...ys), mn = Math.min(...ys);
    const relMax = mx - TOP, relMin = mn - TOP;
    if (ys.length <= 2 && relMin < -15 && relMax > -0.6) line += '.';
    else if (ys.length <= 2) line += 'n';
    else line += String(Math.min(9, Math.max(0, Math.round(-relMax / 2))));
  }
  console.log(String(z).padStart(4) + ' ' + line);
}

console.log('\n=== 逐 z 行「完全贯穿」的 x 范围 ===');
for (let z = Z0; z <= Z1; z += ST) {
  const xs = [];
  for (let x = X0; x <= X1; x += ST) if (!allY(x, z).length) xs.push(x);
  if (xs.length) console.log(String(z).padStart(4) + ` x ${Math.min(...xs)} ~ ${Math.max(...xs)}（${xs.length} 格）`);
}
