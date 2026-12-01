/* 第 112 轮：末端放置台「中间空位」地形 —— 竖直射线柱状剖面 + 通行图
 * 输出：
 *   1) ASCII 地形图（字符 = 最高面相对台面的 mm 档）
 *   2) 逐 z 行「完全贯穿」的 x 范围
 *   3) 若干关键点的竖直交点（用于定槽底/销顶/板厚）
 */
const fs = require('fs');
const path = require('path');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const buf = fs.readFileSync(path.join(ROOT, 'models/plane_src.stl'));
const n = buf.readUInt32LE(80);
const T = new Float32Array(n * 9);
{ let off = 84; for (let i = 0; i < n; i++) { off += 12; for (let k = 0; k < 9; k++) T[i * 9 + k] = buf.readFloatLE(off + k * 4); off += 38; } }

// 2mm 桶索引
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
const X0 = 168, X1 = 252, Z0 = 480, Z1 = 594, ST = 2;
console.log('=== 中间空位地形（x ' + X0 + '→' + X1 + '，z ' + Z0 + '→' + Z1 + '，步长 ' + ST + ' mm）===');
console.log('图例：o 完全贯穿   . 只有台板上下两面（实心，−17）   n 少量面（销/局部）');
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

console.log('\n=== 逐 x 列「完全贯穿」的 z 范围 ===');
for (let x = X0; x <= X1; x += ST) {
  const zs = [];
  for (let z = Z0; z <= Z1; z += ST) if (!allY(x, z).length) zs.push(z);
  if (zs.length) console.log(String(x).padStart(4) + ` z ${Math.min(...zs)} ~ ${Math.max(...zs)}（${zs.length} 格）`);
}

// 关键点
const pts = [
  ['槽中心', 209.0, 535.0],
  ['圆盘中心位', 209.0, 537.0],
  ['板左上', 186, 500], ['板右上', 232, 500],
  ['板左下', 186, 570], ['板右下', 232, 570],
  ['槽臂上', 209, 505], ['槽臂下', 209, 570],
  ['槽外沿左', 189, 535], ['槽外沿右', 229, 535],
];
console.log('\n=== 关键点竖直交点（相对台面 mm，从高到低）===');
for (const [nm, x, z] of pts) {
  const ys = allY(x, z).sort((a, b) => b - a);
  const out = [];
  for (const y of ys) if (!out.length || Math.abs(out[out.length - 1] - y) > 0.05) out.push(y);
  console.log(nm.padEnd(12, ' ') + `(${x}, ${z}) → ` + (out.length ? out.map(y => (y - TOP).toFixed(2)).join(' | ') : '（贯穿）'));
}
