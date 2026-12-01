// 量吸盘 STL 的轴向轮廓：每个 y 切片的最大半径 / 顶点数，判断分段与材质带
const fs = require('fs');
const buf = fs.readFileSync(process.argv[2] || 'models/cup_src.stl');
const n = buf.readUInt32LE(80);
const xs = [], ys = [], zs = [];
let off = 84;
const P = new Float32Array(n * 9);
for (let i = 0; i < n; i++) {
  off += 12;
  for (let k = 0; k < 9; k++) P[i * 9 + k] = buf.readFloatLE(off + k * 4);
  off += 36 + 2;
}
let mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
for (let i = 0; i < n * 3; i++) for (let a = 0; a < 3; a++) {
  const v = P[i * 3 + a]; if (v < mn[a]) mn[a] = v; if (v > mx[a]) mx[a] = v;
}
// 轴线：取最底部 2mm 内顶点的 xz 均值（吸嘴面）
let sx = 0, sz = 0, c = 0;
for (let i = 0; i < n * 3; i++) {
  if (P[i * 3 + 1] < mn[1] + 2) { sx += P[i * 3]; sz += P[i * 3 + 2]; c++; }
}
const ax = sx / c, az = sz / c;
console.log('bbox', mn.map(v => v.toFixed(2)), mx.map(v => v.toFixed(2)));
console.log('吸嘴面顶点数', c, '轴线中心', ax.toFixed(2), az.toFixed(2));
const H = mx[1] - mn[1];
const bins = [];
const step = 1;
for (let y = mn[1]; y < mx[1]; y += step) {
  let rmax = 0, nv = 0, rsum = 0;
  for (let i = 0; i < n * 3; i++) {
    const Y = P[i * 3 + 1];
    if (Y < y || Y >= y + step) continue;
    const r = Math.hypot(P[i * 3] - ax, P[i * 3 + 2] - az);
    nv++; rsum += r; if (r > rmax) rmax = r;
  }
  bins.push({ y: +(y - mn[1]).toFixed(0), rmax: +rmax.toFixed(1), rmean: nv ? +(rsum / nv).toFixed(1) : 0, nv });
}
// 合并：只打印轮廓变化处
let prev = -1;
for (const b of bins) {
  if (Math.abs(b.rmax - prev) > 0.8 || b.nv > 400) { console.log(`y=${String(b.y).padStart(3)}  rmax=${String(b.rmax).padStart(6)}  n=${b.nv}`); prev = b.rmax; }
}
