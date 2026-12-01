// 从 STL 几何里量关节轴线：对指定壳体的指定顶点子集做 RANSAC 圆拟合
// 用法：node tools/stl_rig_probe.js
const fs = require('fs');
const path = require('path');

const SRC = process.argv[2] || path.resolve(__dirname, '../models/abb_src.stl');
const buf = fs.readFileSync(SRC);
const nTri = buf.readUInt32LE(80);

// ---- 读顶点（mm）----
const P = new Float64Array(nTri * 9);
let off = 84;
for (let i = 0; i < nTri; i++) {
  off += 12;
  for (let k = 0; k < 9; k++) P[i * 9 + k] = buf.readFloatLE(off + k * 4);
  off += 38;
}

// ---- 焊接 + 连通域 ----
const Q = 1e4, mapv = new Map(), tri = new Int32Array(nTri * 3);
for (let i = 0; i < nTri * 3; i++) {
  const x = Math.round(P[i * 3] * Q), y = Math.round(P[i * 3 + 1] * Q), z = Math.round(P[i * 3 + 2] * Q);
  const key = x + ',' + y + ',' + z;
  let id = mapv.get(key);
  if (id === undefined) { id = mapv.size; mapv.set(key, id); }
  tri[i] = id;
}
const nv = mapv.size;
// 顶点坐标表（用第一个出现的原始坐标）
const VX = new Float64Array(nv), VY = new Float64Array(nv), VZ = new Float64Array(nv);
{
  const seen = new Uint8Array(nv);
  for (let i = 0; i < nTri * 3; i++) {
    const id = tri[i];
    if (!seen[id]) { seen[id] = 1; VX[id] = P[i * 3]; VY[id] = P[i * 3 + 1]; VZ[id] = P[i * 3 + 2]; }
  }
}
const par = new Int32Array(nv);
for (let i = 0; i < nv; i++) par[i] = i;
const find = x => { while (par[x] !== x) { par[x] = par[par[x]]; x = par[x]; } return x; };
const uni = (a, b) => { a = find(a); b = find(b); if (a !== b) par[a] = b; };
for (let i = 0; i < nTri; i++) { uni(tri[i * 3], tri[i * 3 + 1]); uni(tri[i * 3 + 1], tri[i * 3 + 2]); }

// 每个顶点所属连通块，按块大小编号（与 stl_info 的顺序一致）
const shellTris = new Map();
for (let i = 0; i < nTri; i++) {
  const r = find(tri[i * 3]);
  shellTris.set(r, (shellTris.get(r) || 0) + 1);
}
const rank = new Map([...shellTris.entries()].sort((a, b) => b[1] - a[1]).map(([r], i) => [r, i]));
const shellOf = new Int32Array(nv);
for (let id = 0; id < nv; id++) shellOf[id] = rank.get(find(id));

// ---- RANSAC 圆拟合（在 (u,v) 平面上）----
function fitCircle(pts, tol = 1.2) {
  if (pts.length < 12) return null;
  let best = null;
  const rand = (n) => Math.floor(Math.random() * n);
  for (let it = 0; it < 4000; it++) {
    const a = pts[rand(pts.length)], b = pts[rand(pts.length)], c = pts[rand(pts.length)];
    const d = 2 * (a[0] * (b[1] - c[1]) + b[0] * (c[1] - a[1]) + c[0] * (a[1] - b[1]));
    if (Math.abs(d) < 1e-6) continue;
    const ux = ((a[0] ** 2 + a[1] ** 2) * (b[1] - c[1]) + (b[0] ** 2 + b[1] ** 2) * (c[1] - a[1]) + (c[0] ** 2 + c[1] ** 2) * (a[1] - b[1])) / d;
    const uy = ((a[0] ** 2 + a[1] ** 2) * (c[0] - b[0]) + (b[0] ** 2 + b[1] ** 2) * (a[0] - c[0]) + (c[0] ** 2 + c[1] ** 2) * (b[0] - a[0])) / d;
    const r = Math.hypot(a[0] - ux, a[1] - uy);
    if (!(r > 5 && r < 400)) continue;
    let inl = 0;
    for (const p of pts) if (Math.abs(Math.hypot(p[0] - ux, p[1] - uy) - r) < tol) inl++;
    if (!best || inl > best.inl) best = { ux, uy, r, inl };
  }
  if (!best) return null;
  // 用内点做一次最小二乘精修（Kasa）
  const inliers = pts.filter(p => Math.abs(Math.hypot(p[0] - best.ux, p[1] - best.uy) - best.r) < tol);
  if (inliers.length < 12) return best;
  let Sx = 0, Sy = 0, Sxx = 0, Syy = 0, Sxy = 0, Sxz = 0, Syz = 0, Sz = 0;
  for (const [u, v] of inliers) {
    const z = u * u + v * v;
    Sx += u; Sy += v; Sxx += u * u; Syy += v * v; Sxy += u * v; Sxz += u * z; Syz += v * z; Sz += z;
  }
  const N = inliers.length;
  // 解 [Sxx Sxy Sx; Sxy Syy Sy; Sx Sy N] [D E F]^T = -[Sxz Syz Sz]^T
  const A = [[Sxx, Sxy, Sx, -Sxz], [Sxy, Syy, Sy, -Syz], [Sx, Sy, N, -Sz]];
  for (let i = 0; i < 3; i++) {
    let p = i;
    for (let k = i + 1; k < 3; k++) if (Math.abs(A[k][i]) > Math.abs(A[p][i])) p = k;
    [A[i], A[p]] = [A[p], A[i]];
    const pv = A[i][i] || 1e-12;
    for (let j = i; j < 4; j++) A[i][j] /= pv;
    for (let k = 0; k < 3; k++) if (k !== i) { const f = A[k][i]; for (let j = i; j < 4; j++) A[k][j] -= f * A[i][j]; }
  }
  const D = A[0][3], E = A[1][3], F = A[2][3];
  const cx = -D / 2, cy = -E / 2, rr = Math.sqrt(Math.max(cx * cx + cy * cy - F, 0));
  let err = 0; for (const p of inliers) err += Math.abs(Math.hypot(p[0] - cx, p[1] - cy) - rr);
  return { ux: cx, uy: cy, r: rr, inl: inliers.length, total: pts.length, rms: err / inliers.length };
}

// ---- 取子集 ----
function pick(shell, f) {
  const out = [];
  for (let id = 0; id < nv; id++) {
    if (shellOf[id] !== shell) continue;
    if (f(VX[id], VY[id], VZ[id])) out.push([VX[id], VY[id], VZ[id]]);
  }
  return out;
}
const proj = (pts, ax) => pts.map(p => {
  if (ax === 'yz') return [p[1], p[2]];
  if (ax === 'xz') return [p[0], p[2]];
  return [p[0], p[1]];
});

const NAME = ['大臂', '回转座', '腕部', '底座', '法兰', '小臂', '腕环', '杂a', '杂b'];
const tests = [
  // J1 竖直轴：底座筒身的圆柱面
  ['J1 底座筒身(黄#3)', 3, (x, y, z) => y > 940 && y < 1060, 'xz'],
  ['J1 底座底板(黄#3)', 3, (x, y, z) => y < 892, 'xz'],
  ['J1 回转座裙边(绿#1)', 1, (x, y, z) => y > 1120 && y < 1180, 'xz'],
  // J2 水平轴（沿 X）：回转座两侧的圆形端盖
  ['J2 端盖左(绿#1 x<12)', 1, (x) => x < 12, 'yz'],
  ['J2 端盖右(绿#1 x>255)', 1, (x) => x > 255, 'yz'],
  ['J2 大臂侧板(红#0 x<12)', 0, (x) => x < 12, 'yz'],
  // J3 水平轴（沿 X）：肘部
  ['J3 大臂肘部(红#0 x<40)', 0, (x, y) => x < 40 && y > 1600, 'yz'],
  ['J3 小臂后端(青#5 x<40)', 5, (x) => x < 40, 'yz'],
  ['J3 小臂侧板(青#5 x>230)', 5, (x) => x > 230, 'yz'],
  // 前臂轴线（沿 Z）：腕环 / 法兰
  ['J4 腕环(粉#6)', 6, () => true, 'xy'],
  ['J6 法兰(紫#4)', 4, () => true, 'xy'],
  ['腕部(蓝#2) 全', 2, () => true, 'xy'],
  // J5 俯仰轴（沿 X）：腕部侧面
  ['J5 腕部侧面(蓝#2 x<90)', 2, (x) => x < 90, 'yz'],
  ['J5 腕部侧面(蓝#2 x>190)', 2, (x) => x > 190, 'yz'],
];

console.log('%-26s %6s %8s %8s %8s %7s %6s %6s', '子集', '点数', '中心u', '中心v', '半径', '内点', '占比', 'RMS');
for (const [label, shell, f, ax] of tests) {
  const pts = pick(shell, f);
  const r = fitCircle(proj(pts, ax));
  if (!r) { console.log('%-26s %6d  -- 拟合失败 --', label, pts.length); continue; }
  console.log('%-26s %6d %8.2f %8.2f %8.2f %7d %6.2f %6.2f',
    label, pts.length, r.ux, r.uy, r.r, r.inl, r.inl / pts.length, r.rms || 0);
}
