/* 第 112 轮：吸盘顶板的两个端孔位置 vs 台面两枚 φ6 定位销
 * 1) 在顶板高度（y=1073，板上下都在实体范围内）取水平截面，找出板上的空洞
 * 2) 换算到世界坐标，与销位 (208.8,507)/(209.0,567) 比较
 */
const fs = require('fs');
const path = require('path');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
function loadSTL(p) {
  const buf = fs.readFileSync(p);
  const n = buf.readUInt32LE(80);
  const T = [];
  let off = 84;
  for (let i = 0; i < n; i++) {
    off += 12;
    T.push([buf.readFloatLE(off), buf.readFloatLE(off + 4), buf.readFloatLE(off + 8),
            buf.readFloatLE(off + 12), buf.readFloatLE(off + 16), buf.readFloatLE(off + 20),
            buf.readFloatLE(off + 24), buf.readFloatLE(off + 28), buf.readFloatLE(off + 32)]);
    off += 38;
  }
  return T;
}
const cup = loadSTL(path.join(ROOT, 'models/cup_src.stl'));
const TOP = 1078.365;
const TX = 184.15, TY = 0.3, TZ = 0;

// 取 y 平面，只保留跨越该平面的三角形
const PLANES = [1073.0, 1071.0, 1069.0];
for (const YC of PLANES) {
  const segs = [];
  for (const t of cup) {
    for (const [p, q] of [[0, 3], [3, 6], [6, 0]]) {
      const y0 = t[p + 1], y1 = t[q + 1];
      if ((y0 - YC) * (y1 - YC) > 0) continue;
      if (Math.abs(y1 - y0) < 1e-9) continue;
      const k = (YC - y0) / (y1 - y0);
      if (k < -1e-9 || k > 1 + 1e-9) continue;
      segs.push([t[p] + k * (t[q] - t[p]), t[p + 2] + k * (t[q + 2] - t[p + 2])]);
    }
  }
  // 在板 footprint 内 0.5mm 网格判断是否在实体里（射线法：向右发水平射线数交点）
  const xs = [], zs = [];
  for (const [x, z] of segs) { xs.push(x); zs.push(z); }
  const x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
  function inside(x, z) {
    let c = 0;
    for (let i = 0; i < segs.length; i += 2) {
      const a = segs[i], b = segs[i + 1];
      if (!a || !b) continue;
      if ((a[1] > z) !== (b[1] > z)) {
        const xx = a[0] + (z - a[1]) / (b[1] - a[1]) * (b[0] - a[0]);
        if (xx > x) c++;
      }
    }
    return (c & 1) === 1;
  }
  // 找空洞：在 footprint 内、不在实体里的连通区域
  const ST = 0.5;
  const nx = Math.ceil((x1 - x0) / ST) + 1, nz = Math.ceil((z1 - z0) / ST) + 1;
  const grid = [];
  for (let j = 0; j < nz; j++) {
    const row = [];
    for (let i = 0; i < nx; i++) row.push(inside(x0 + i * ST, z0 + j * ST) ? 1 : 0);
    grid.push(row);
  }
  // 洪水填充空白（从边缘进入的算外部，不算孔）
  const seen = grid.map(r => r.map(() => 0));
  const q = [];
  for (let i = 0; i < nx; i++) { q.push([i, 0], [i, nz - 1]); }
  for (let j = 0; j < nz; j++) { q.push([0, j], [nx - 1, j]); }
  while (q.length) {
    const [i, j] = q.pop();
    if (i < 0 || j < 0 || i >= nx || j >= nz) continue;
    if (grid[j][i] || seen[j][i]) continue;
    seen[j][i] = 1;
    q.push([i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]);
  }
  const holes = [];
  const mark = grid.map(r => r.map(() => 0));
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    if (grid[j][i] || seen[j][i] || mark[j][i]) continue;
    const st = [[i, j]]; mark[j][i] = 1;
    let mni = i, mxi = i, mnj = j, mxj = j, cnt = 0, sx2 = 0, sz2 = 0;
    while (st.length) {
      const [a, b] = st.pop(); cnt++;
      const X = x0 + a * ST, Z = z0 + b * ST; sx2 += X; sz2 += Z;
      if (a < mni) mni = a; if (a > mxi) mxi = a; if (b < mnj) mnj = b; if (b > mxj) mxj = b;
      for (const [da, db] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const i2 = a + da, j2 = b + db;
        if (i2 < 0 || j2 < 0 || i2 >= nx || j2 >= nz) continue;
        if (grid[j2][i2] || mark[j2][i2]) continue;
        mark[j2][i2] = 1; st.push([i2, j2]);
      }
    }
    holes.push({
      n: cnt,
      x: [x0 + mni * ST, x0 + mxi * ST], z: [z0 + mnj * ST, z0 + mxj * ST],
      cx: sx2 / cnt, cz: sz2 / cnt,
      w: (mxi - mni) * ST, l: (mxj - mnj) * ST,
    });
  }
  console.log(`\n=== y=${YC}（相对台面 ${(YC - TOP).toFixed(1)}）板截面 x ${x0.toFixed(1)}~${x1.toFixed(1)}  z ${z0.toFixed(1)}~${z1.toFixed(1)} ===`);
  for (const h of holes.filter(h => h.n >= 20).sort((a, b) => b.n - a.n).slice(0, 6)) {
    console.log(`  孔：中心 (${h.cx.toFixed(1)}, ${h.cz.toFixed(1)})  范围 x ${h.x[0].toFixed(1)}~${h.x[1].toFixed(1)}  z ${h.z[0].toFixed(1)}~${h.z[1].toFixed(1)}  ≈ ${h.w.toFixed(1)} × ${h.l.toFixed(1)}`);
  }
}

// 台面销位 → 吸盘局部坐标
console.log('\n=== 定位销在吸盘局部坐标里的位置 ===');
for (const [z, x] of [[507, 208.8], [567, 209.0]]) {
  console.log(`  世界销 (${x}, ${z}) → 吸盘局部 (${(x - TX).toFixed(2)}, ${z - TZ})  φ6 → 半径 3`);
}
console.log('  顶板顶面 1075.4（局部）、板顶世界 2.1179；销顶 = 台面 2.1202 → 销露出板顶 2.3 mm');
