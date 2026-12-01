// 夹爪 STL 的 ZY / XY 轮廓（ASCII）
const fs = require('fs'), path = require('path');
const buf = fs.readFileSync(path.join(path.resolve(__dirname, '..'), 'models/grip_src.stl'));
const n = buf.readUInt32LE(80);
const P = [];
let off = 84;
for (let i = 0; i < n; i++) { off += 12; for (let k = 0; k < 3; k++) P.push([buf.readFloatLE(off + k * 12), buf.readFloatLE(off + k * 12 + 4), buf.readFloatLE(off + k * 12 + 8)]); off += 38; }
const CELL = 2;
function draw(ax, ay, x0, x1, y0, y1, title) {
  const W = Math.round((x1 - x0) / CELL), H = Math.round((y1 - y0) / CELL);
  const g = Array.from({ length: H }, () => new Array(W).fill(' '));
  for (const p of P) {
    const u = Math.floor((p[ax] - x0) / CELL), v = Math.floor((p[ay] - y0) / CELL);
    if (u < 0 || v < 0 || u >= W || v >= H) continue;
    g[v][u] = '#';
  }
  console.log('\n=== ' + title);
  for (let v = H - 1; v >= 0; v--) {
    let line = ''; for (let u = 0; u < W; u++) line += g[v][u];
    if (line.trim()) console.log(String((y0 + v * CELL).toFixed(0)).padStart(5) + ' |' + line);
  }
  let r = '      '; for (let u = 0; u < W; u += 10) r += String((x0 + u * CELL).toFixed(0)).padEnd(20).slice(0, 20);
  console.log(r);
}
draw(2, 1, 490, 582, 935, 1085, 'ZY（横 z，竖 y）');
draw(0, 1, -2, 52, 935, 1085, 'XY（横 x，竖 y）');
