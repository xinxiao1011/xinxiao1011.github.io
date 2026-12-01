// 第 108 轮：STL 剖面线（给定平面，输出线段），供 Python 画成 CAD 剖面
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
const cfg = JSON.parse(process.argv[2]);   // {axis:'z'|'x', at:0.8675, box:{...}, step}
const ax = cfg.axis === 'z' ? 2 : 0;
const segs = [];
for (const t of T) {
  const c = [(t[0][0] + t[1][0] + t[2][0]) / 3, (t[0][1] + t[1][1] + t[2][1]) / 3, (t[0][2] + t[1][2] + t[2][2]) / 3];
  const b = cfg.box;
  if (c[0] < b.x0 || c[0] > b.x1 || c[1] < b.y0 || c[1] > b.y1 || c[2] < b.z0 || c[2] > b.z1) continue;
  const d = t.map(p => p[ax] - cfg.at);
  const P = [];
  for (let i = 0; i < 3; i++) {
    const j = (i + 1) % 3;
    if ((d[i] > 0 && d[j] < 0) || (d[i] < 0 && d[j] > 0)) {
      const u = d[i] / (d[i] - d[j]);
      P.push([0, 1, 2].map(k => t[i][k] + (t[j][k] - t[i][k]) * u));
    }
  }
  if (P.length === 2) segs.push([P[0], P[1]]);
}
fs.writeFileSync(path.join(__dirname, 'section.json'), JSON.stringify({ axis: cfg.axis, at: cfg.at, segs }));
console.log('剖面线', segs.length, '条  axis', cfg.axis, 'at', cfg.at);
