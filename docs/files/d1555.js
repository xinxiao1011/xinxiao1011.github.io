// 第 108 轮：把指定盒子里的三角形投影成 ASCII 剪影（xy / zy 两个方向）
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../../../..');
const SRC = path.join(ROOT, 'models/plate_src.stl');
const S = 2.386016545956327e-3, SZ0 = 445.6414490, OX = -0.9413, OY = 1.6502, OZ = 0.6526;
const toW = (x, y, z) => [OX + x * S, OY + y * S, OZ + (z - SZ0) * S];
const buf = fs.readFileSync(SRC), n = buf.readUInt32LE(80);
const T = [];
let off = 84;
for (let i = 0; i < n; i++) {
  off += 12;
  const t = [];
  for (let k = 0; k < 3; k++) t.push(toW(buf.readFloatLE(off + k * 12), buf.readFloatLE(off + k * 12 + 4), buf.readFloatLE(off + k * 12 + 8)));
  off += 38;
  T.push(t);
}
const cfg = JSON.parse(process.argv[2]);
const { box, step } = cfg;
const inside = t => t.every(p => p[0] > box.x0 && p[0] < box.x1 && p[1] > box.y0 && p[1] < box.y1 && p[2] > box.z0 && p[2] < box.z1);
const sel = [];
for (const t of T) {
  const c = [(t[0][0] + t[1][0] + t[2][0]) / 3, (t[0][1] + t[1][1] + t[2][1]) / 3, (t[0][2] + t[1][2] + t[2][2]) / 3];
  if (c[0] > box.x0 && c[0] < box.x1 && c[1] > box.y0 && c[1] < box.y1 && c[2] > box.z0 && c[2] < box.z1) sel.push(t);
}
function proj(ax, ay, la, lb) {
  const nx = Math.ceil((ax[1] - ax[0]) / step) + 1, ny = Math.ceil((ay[1] - ay[0]) / step) + 1;
  const g = new Uint8Array(nx * ny);
  for (const t of sel) for (const p of t) {
    const i = Math.round((p[la] - ax[0]) / step), j = Math.round((p[lb] - ay[0]) / step);
    if (i >= 0 && i < nx && j >= 0 && j < ny) g[j * nx + i] = 1;
  }
  console.log('\n--- ' + 'xyz'[la] + '-' + 'xyz'[lb] + ' 投影（' + ('xyz'[la]) + ' → 右, ' + ('xyz'[lb]) + ' ↑）');
  for (let j = ny - 1; j >= 0; j--) {
    let line = '';
    for (let i = 0; i < nx; i++) line += g[j * nx + i] ? '#' : '.';
    console.log(ay[0] + j * step + '  ' + line + '   ' + (ay[0] + j * step).toFixed(4));
  }
  let s = '        ';
  for (let i = 0; i < nx; i += 5) s += ('xyz'[la] + (ax[0] + i * step).toFixed(3)).padEnd(10);
  console.log(s);
}
console.log('选中三角形', sel.length, '（质心在盒内）');
proj([box.x0, box.x1], [box.y0, box.y1], 0, 1);
proj([box.z0, box.z1], [box.y0, box.y1], 2, 1);
