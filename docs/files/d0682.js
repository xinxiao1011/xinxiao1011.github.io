// 夹爪 STL 结构：连通域 + 沿 y 的分层统计（找爪指与本体交界）+ 爪指在 z 向的分布
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const buf = fs.readFileSync(path.join(ROOT, 'models/grip_src.stl'));
const nTri = buf.readUInt32LE(80);
const T = [];
let off = 84;
for (let i = 0; i < nTri; i++) {
  off += 12;
  const t = [];
  for (let k = 0; k < 3; k++) t.push([buf.readFloatLE(off + k * 12), buf.readFloatLE(off + k * 12 + 4), buf.readFloatLE(off + k * 12 + 8)]);
  off += 38;
  T.push(t);
}
const key = (p) => Math.round(p[0] * 200) + ',' + Math.round(p[1] * 200) + ',' + Math.round(p[2] * 200);
const vmap = new Map(); const vrep = [];
for (const t of T) for (const p of t) { const k = key(p); let r = vmap.get(k); if (r === undefined) { r = vmap.size; vmap.set(k, r); } vrep.push(r); }
// 三角面顶点索引（vrep 是按 3*T 顺序压的）
const par = new Map();
const find = x => { let r = x; while (par.has(r) && par.get(r) !== r) r = par.get(r); while (par.has(x) && par.get(x) !== x) { const nx = par.get(x); par.set(x, r); x = nx; } return r; };
const uni = (a, b) => { a = find(a); b = find(b); if (a !== b) par.set(a, b); };
const e = new Map();
for (let i = 0; i < nTri; i++) {
  const a = vrep[i * 3], b = vrep[i * 3 + 1], c = vrep[i * 3 + 2];
  for (const [u, v] of [[a, b], [b, c], [c, a]]) {
    const k = u < v ? u + '_' + v : v + '_' + u;
    const o = e.get(k);
    if (o === undefined) e.set(k, i); else uni(o, i);
  }
}
const comp = new Map();
for (let i = 0; i < nTri; i++) { const r = find(i); let g = comp.get(r); if (!g) { g = { tris: 0, min: [1e9, 1e9, 1e9], max: [-1e9, -1e9, -1e9] }; comp.set(r, g); } g.tris++; for (const p of T[i]) for (let q = 0; q < 3; q++) { if (p[q] < g.min[q]) g.min[q] = p[q]; if (p[q] > g.max[q]) g.max[q] = p[q]; } }
const comps = [...comp.values()].sort((a, b) => b.tris - a.tris);
console.log('连通域', comps.length);
comps.forEach((c, i) => console.log(' #' + i, 'tris', c.tris, 'size', c.max.map((v, q) => (v - c.min[q]).toFixed(2)).join(' x '), 'min', c.min.map(v => v.toFixed(2)).join(','), 'max', c.max.map(v => v.toFixed(2)).join(',')));

// 主件沿 y 的分层（2 mm）：面数 + z 分布
const main = comps[0];
const byY = new Map();
for (let i = 0; i < nTri; i++) {
  if (find(i) !== [...comp.keys()].find(k => comp.get(k) === main)) continue;
  const cy = (T[i][0][1] + T[i][1][1] + T[i][2][1]) / 3;
  const cz = (T[i][0][2] + T[i][1][2] + T[i][2][2]) / 3;
  const b = Math.floor(cy / 5) * 5;
  let r = byY.get(b); if (!r) { r = { n: 0, zmin: 1e9, zmax: -1e9, zmid: 0 }; byY.set(b, r); }
  r.n++; r.zmin = Math.min(r.zmin, cz); r.zmax = Math.max(r.zmax, cz);
}
console.log('\n主件 y 分层（5 mm）：');
for (const [y, r] of [...byY.entries()].sort((a, b) => a[0] - b[0])) console.log(String(y).padStart(6), String(r.n).padStart(6), 'z', r.zmin.toFixed(1), '~', r.zmax.toFixed(1));

// 爪指线以下：按 z 聚类
const CUT = parseFloat(process.argv[2] || '1005.4');
const below = [];
for (let i = 0; i < nTri; i++) {
  const cy = (T[i][0][1] + T[i][1][1] + T[i][2][1]) / 3;
  if (cy >= CUT) continue;
  const cz = (T[i][0][2] + T[i][1][2] + T[i][2][2]) / 3;
  below.push(cz);
}
below.sort((a, b) => a - b);
console.log('\n爪指线 y<' + CUT + ' 共', below.length, '面；z 直方图（5 mm）:');
const hist = new Map();
for (const z of below) { const b = Math.floor(z / 5) * 5; hist.set(b, (hist.get(b) || 0) + 1); }
for (const [z, n] of [...hist.entries()].sort((a, b) => a[0] - b[0])) console.log(String(z).padStart(6), String(n).padStart(6));
