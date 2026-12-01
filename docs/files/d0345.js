// 分析 STL：包围盒、三角面数、按连通性分件（判断能不能当 6 轴机械臂拆件用）
const fs = require('fs');

const file = process.argv[2];
const buf = fs.readFileSync(file);
const n = buf.readUInt32LE(80);
console.log('三角面数', n, '文件字节', buf.length);

// ---- 读顶点 ----
const V = new Int32Array(n * 9);          // 量化后的坐标（1e-4 mm）
const F = new Float64Array(n * 9);        // 原始坐标
const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
const Q = 1e4;
let off = 84;
for (let i = 0; i < n; i++) {
  off += 12;                              // 跳过法向
  for (let k = 0; k < 9; k++) {
    const v = buf.readFloatLE(off + k * 4);
    F[i * 9 + k] = v;
    const q = Math.round(v * Q);
    V[i * 9 + k] = q;
    const ax = k % 3;
    if (v < min[ax]) min[ax] = v;
    if (v > max[ax]) max[ax] = v;
  }
  off += 36 + 2;
}
const size = max.map((m, i) => m - min[i]);
console.log('包围盒 min', min.map(v => v.toFixed(2)).join(', '));
console.log('包围盒 max', max.map(v => v.toFixed(2)).join(', '));
console.log('尺寸', size.map(v => v.toFixed(2)).join(' x '));
console.log('最大维度', Math.max(...size).toFixed(2));

// ---- 顶点焊接 + 并查集 ----
const map = new Map();
function vid(i, k) {
  const key = V[i * 3 * 3 + k * 3] + ',' + V[i * 3 * 3 + k * 3 + 1] + ',' + V[i * 3 * 3 + k * 3 + 2];
  let id = map.get(key);
  if (id === undefined) { id = map.size; map.set(key, id); }
  return id;
}
const tri = new Int32Array(n * 3);
for (let i = 0; i < n; i++) {
  tri[i * 3] = vid(i, 0);
  tri[i * 3 + 1] = vid(i, 1);
  tri[i * 3 + 2] = vid(i, 2);
}
const nv = map.size;
console.log('焊接后顶点', nv);

const parent = new Int32Array(nv);
for (let i = 0; i < nv; i++) parent[i] = i;
function find(x) { while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; } return x; }
function uni(a, b) { a = find(a); b = find(b); if (a !== b) parent[a] = b; }
for (let i = 0; i < n; i++) {
  uni(tri[i * 3], tri[i * 3 + 1]);
  uni(tri[i * 3 + 1], tri[i * 3 + 2]);
}

// ---- 统计每个连通块 ----
const shells = new Map();
for (let i = 0; i < n; i++) {
  const r = find(tri[i * 3]);
  let s = shells.get(r);
  if (!s) { s = { tris: 0, min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] }; shells.set(r, s); }
  s.tris++;
  for (let k = 0; k < 9; k++) {
    const v = F[i * 9 + k], ax = k % 3;
    if (v < s.min[ax]) s.min[ax] = v;
    if (v > s.max[ax]) s.max[ax] = v;
  }
}
const list = [...shells.values()].sort((a, b) => b.tris - a.tris);
console.log('连通块数量', list.length);
list.slice(0, 25).forEach((s, i) => {
  const sz = s.max.map((m, j) => m - s.min[j]);
  const c = s.max.map((m, j) => (m + s.min[j]) / 2);
  console.log(`#${i} 面${String(s.tris).padStart(7)}  尺寸 ${sz.map(v => v.toFixed(1)).join(' x ').padEnd(28)} 中心 ${c.map(v => v.toFixed(1)).join(', ')}`);
});
const rest = list.slice(25);
if (rest.length) console.log(`…其余 ${rest.length} 块，合计 ${rest.reduce((a, s) => a + s.tris, 0)} 面`);
