/* 第 111 轮：在「末端放置台平面」STL 里找出 3 个安装空位
 * 做法：俯视高度图（每个 x-z 格子取该柱内最高面 y），低于台面 0.5mm 的为凹陷，
 *       连通域标记 → 输出每个空位的 bbox / 质心 / 各方向开口情况。
 */
const fs = require('fs');
const path = require('path');

const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const STL = process.argv[2] || path.join(ROOT, 'models/plane_src.stl');

// ---- 读 STL ----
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
console.log('STL', path.basename(STL), '面数', nTri);

// ---- 桶索引（x-z 平面） ----
const CELL = 2.0; // mm
const B = new Map();
const key = (i, k) => i * 10000 + k;
for (let i = 0; i < nTri; i++) {
  const o = i * 9;
  const xs = [T[o], T[o + 3], T[o + 6]];
  const zs = [T[o + 2], T[o + 5], T[o + 8]];
  const i0 = Math.floor(Math.min(...xs) / CELL), i1 = Math.floor(Math.max(...xs) / CELL);
  const k0 = Math.floor(Math.min(...zs) / CELL), k1 = Math.floor(Math.max(...zs) / CELL);
  for (let a = i0; a <= i1; a++) for (let b = k0; b <= k1; b++) {
    const kk = key(a, b);
    let l = B.get(kk); if (!l) { l = []; B.set(kk, l); }
    l.push(i);
  }
}
console.log('桶数', B.size);

// 点 (x,z) 处所有表面交点的 y
function hits(x, z) {
  const l = B.get(key(Math.floor(x / CELL), Math.floor(z / CELL)));
  if (!l) return null;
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
  return ys.length ? ys : null;
}

// ---- 高度图 ----
const X0 = 2, X1 = 360, Z0 = 448, Z1 = 624, STEP = 1.5;
const nx = Math.round((X1 - X0) / STEP) + 1, nz = Math.round((Z1 - Z0) / STEP) + 1;
const TOP = 1078.365;             // 台面顶（STL 局部）
const grid = new Float32Array(nx * nz).fill(NaN);
for (let j = 0; j < nz; j++) {
  const z = Z0 + j * STEP;
  for (let i = 0; i < nx; i++) {
    const x = X0 + i * STEP;
    const ys = hits(x, z);
    if (ys) grid[j * nx + i] = Math.max(...ys);
  }
}
let mn = 1e9, mx = -1e9;
for (const v of grid) if (!Number.isNaN(v)) { if (v < mn) mn = v; if (v > mx) mx = v; }
console.log('高度范围', mn.toFixed(1), '~', mx.toFixed(1), '（台面', TOP, '）');

// ---- 凹陷连通域 ----
const DEPTH = 0.8;                 // 低于台面 0.8mm 视为凹陷
const seen = new Uint8Array(nx * nz);
const regions = [];
for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
  const idx = j * nx + i;
  if (seen[idx]) continue;
  const v = grid[idx];
  if (Number.isNaN(v) || v > TOP - DEPTH) continue;
  // BFS
  const stack = [idx]; seen[idx] = 1;
  const pts = [];
  while (stack.length) {
    const c = stack.pop();
    const ci = c % nx, cj = (c - ci) / nx;
    pts.push([X0 + ci * STEP, Z0 + cj * STEP, grid[c]]);
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const ni = ci + di, nj = cj + dj;
      if (ni < 0 || nj < 0 || ni >= nx || nj >= nz) continue;
      const nidx = nj * nx + ni;
      if (seen[nidx]) continue;
      const nv = grid[nidx];
      if (Number.isNaN(nv) || nv > TOP - DEPTH) continue;
      seen[nidx] = 1; stack.push(nidx);
    }
  }
  if (pts.length < 60) continue;   // 过滤零星点
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, y0 = 1e9, y1 = -1e9;
  for (const [x, z, y] of pts) {
    x0 = Math.min(x0, x); x1 = Math.max(x1, x);
    z0 = Math.min(z0, z); z1 = Math.max(z1, z);
    y0 = Math.min(y0, y); y1 = Math.max(y1, y);
  }
  regions.push({ n: pts.length, x0, x1, z0, z1, y0, y1, cx: (x0 + x1) / 2, cz: (z0 + z1) / 2, pts });
}
regions.sort((a, b) => a.cx - b.cx);
console.log('\n=== 深度 > ' + DEPTH + 'mm 的凹陷区（按 x 排序）===');
regions.forEach((r, i) => {
  console.log(`[${i}] 采样 ${r.n} 网格`);
  console.log(`    x ${r.x0.toFixed(1)} ~ ${r.x1.toFixed(1)}  (宽 ${(r.x1 - r.x0).toFixed(1)})`);
  console.log(`    z ${r.z0.toFixed(1)} ~ ${r.z1.toFixed(1)}  (宽 ${(r.z1 - r.z0).toFixed(1)})`);
  console.log(`    中心 (${r.cx.toFixed(2)}, ${r.cz.toFixed(2)})  坑底 y ${r.y0.toFixed(1)} ~ ${r.y1.toFixed(1)}  (相对台面 ${(r.y0 - TOP).toFixed(1)} ~ ${(r.y1 - TOP).toFixed(1)})`);
});

// ---- 每个空位：四向开口检测 ----
// 在 bbox 四边外扩 3mm 处，统计该侧「凹陷点」占比，判断 C 形开口方向
for (let i = 0; i < regions.length; i++) {
  const r = regions[i];
  const pts = r.pts;
  const band = 4;
  const sides = { '-x': 0, '+x': 0, '-z': 0, '+z': 0 };
  const tot = { '-x': 0, '+x': 0, '-z': 0, '+z': 0 };
  for (const [x, z, y] of pts) {
    if (x > r.x0 + band) { tot['-x']++; if (y < TOP - DEPTH) sides['-x']++; }
    if (x < r.x1 - band) { tot['+x']++; if (y < TOP - DEPTH) sides['+x']++; }
    if (z > r.z0 + band) { tot['-z']++; if (y < TOP - DEPTH) sides['-z']++; }
    if (z < r.z1 - band) { tot['+z']++; if (y < TOP - DEPTH) sides['+z']++; }
  }
  console.log(`[${i}] 边缘带凹陷占比  -x ${sides['-x']}/${tot['-x']}  +x ${sides['+x']}/${tot['+x']}  -z ${sides['-z']}/${tot['-z']}  +z ${sides['+z']}/${tot['+z']}`);
}

// ---- 输出高度图 PNG 用的原始数据 ----
fs.writeFileSync(path.join(ROOT, 'tools/qa/_scratch/round111/heightmap.json'), JSON.stringify({
  x0: X0, z0: Z0, step: STEP, nx, nz, top: TOP,
  rows: Array.from({ length: nz }, (_, j) => Array.from({ length: nx }, (_, i) => {
    const v = grid[j * nx + i];
    return Number.isNaN(v) ? -9999 : +(v - TOP).toFixed(2);
  })),
}));
console.log('\nheightmap.json 已写');
