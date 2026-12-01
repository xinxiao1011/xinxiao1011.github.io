/* 第 111 轮：夹爪（grip_src.stl）顶面特征 —— 顶板轮廓 + 沉头孔位置
 * 输出：若干 y 高度的水平截面轮廓包围盒 / 顶面高度洼陷区 / 逐行 x 范围
 */
const fs = require('fs');
const path = require('path');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const STL = path.join(ROOT, 'models/grip_src.stl');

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
const CELL = 1.0, B = new Map(), key = (i, k) => i * 100000 + k;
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

const YMAX = 1081.365, YMIN = 942.398;

// ---- 1. 分层轮廓：每个 y 高度上，实体占据的 x/z 范围 ----
console.log('=== 夹爪按高度分层的截面范围（局部坐标）===');
for (const dy of [0.2, 1, 2, 3, 4, 6, 8, 12, 20, 30, 40, 60, 80, 100, 120, 135, 137]) {
  const y = YMAX - dy;
  const xs = [], zs = [];
  for (let x = -1; x <= 51; x += 0.5) for (let z = 494; z <= 578; z += 0.5) {
    const t = topY(x, z);
    if (!Number.isNaN(t) && t >= y - 1e-6) { xs.push(x); zs.push(z); }
  }
  if (!xs.length) { console.log(`y=${y.toFixed(1)}（台面上 ${(y - 1078.365).toFixed(1)} / 顶下 ${dy}）: 无实体`); continue; }
  console.log(`y=${y.toFixed(1)}（相对顶 −${dy}）: x ${Math.min(...xs).toFixed(1)}~${Math.max(...xs).toFixed(1)}  z ${Math.min(...zs).toFixed(1)}~${Math.max(...zs).toFixed(1)}  面积格 ${xs.length}`);
}

// ---- 2. 顶面高度图（相对 YMAX），找沉头孔 ----
const X0 = 0, X1 = 50, Z0 = 495, Z1 = 577, STEP = 0.5;
const nx = Math.round((X1 - X0) / STEP) + 1, nz = Math.round((Z1 - Z0) / STEP) + 1;
const g = new Float32Array(nx * nz).fill(NaN);
for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
  const v = topY(X0 + i * STEP, Z0 + j * STEP);
  if (!Number.isNaN(v)) g[j * nx + i] = v - YMAX;
}
fs.writeFileSync(path.join(ROOT, 'tools/qa/_scratch/round111/grip_hmap.json'), JSON.stringify({
  x0: X0, z0: Z0, step: STEP, nx, nz,
  rows: Array.from({ length: nz }, (_, j) => Array.from({ length: nx }, (_, i) => {
    const v = g[j * nx + i]; return Number.isNaN(v) ? -9999 : +v.toFixed(2);
  })),
}));

// ---- 3. 顶面洼陷（沉头孔）：连通域 ----
const seen = new Uint8Array(nx * nz);
const holes = [];
for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
  const idx = j * nx + i;
  if (seen[idx]) continue;
  const v = g[idx];
  if (Number.isNaN(v) || v > -0.25 || v < -6) continue;   // 顶面下 0.25~6mm 的洼陷
  const st = [idx]; seen[idx] = 1; const pts = [];
  while (st.length) {
    const c = st.pop(); const ci = c % nx, cj = (c - ci) / nx;
    pts.push([X0 + ci * STEP, Z0 + cj * STEP, g[c]]);
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const ni = ci + di, nj = cj + dj;
      if (ni < 0 || nj < 0 || ni >= nx || nj >= nz) continue;
      const nidx = nj * nx + ni; if (seen[nidx]) continue;
      const nv = g[nidx];
      if (Number.isNaN(nv) || nv > -0.25 || nv < -6) continue;
      seen[nidx] = 1; st.push(nidx);
    }
  }
  if (pts.length < 12) continue;
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, y0 = 1e9;
  for (const [x, z, y] of pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); y0 = Math.min(y0, y); }
  holes.push({ n: pts.length, x0, x1, z0, z1, y0, cx: (x0 + x1) / 2, cz: (z0 + z1) / 2, dx: x1 - x0, dz: z1 - z0 });
}
holes.sort((a, b) => a.cz - b.cz);
console.log('\n=== 顶面洼陷（沉头孔，深度 0.25~6mm）===');
holes.forEach((h, i) => console.log(
  `[${i}] 中心 (${h.cx.toFixed(2)}, ${h.cz.toFixed(2)})  Φ≈${((h.dx + h.dz) / 2).toFixed(1)}mm (x ${h.dx.toFixed(1)} × z ${h.dz.toFixed(1)})  深 ${(-h.y0).toFixed(2)}mm  格 ${h.n}`
));

// ---- 4. 顶板外形轮廓（y = YMAX - 1 的截面），逐行 x 范围 ----
console.log('\n=== 顶板轮廓（顶下 1mm 截面）逐行 x 范围 ===');
for (let z = Z0; z <= Z1; z += 4) {
  const xs = [];
  for (let x = -1; x <= 51; x += 0.5) { const t = topY(x, z); if (!Number.isNaN(t) && t >= YMAX - 1) xs.push(x); }
  console.log(`z=${z.toFixed(0)}: ` + (xs.length ? `x ${Math.min(...xs).toFixed(1)}~${Math.max(...xs).toFixed(1)}（宽 ${(Math.max(...xs) - Math.min(...xs)).toFixed(1)}）` : '（无）'));
}
