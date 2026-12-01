/* 第 111 轮：在若干关键 (x,z) 处，列出竖直射线的全部交点 y（mm，局部坐标） */
const fs = require('fs');
const path = require('path');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const STL = path.join(ROOT, 'models/plane_src.stl');

const buf = fs.readFileSync(STL);
const n = buf.readUInt32LE(80);
const T = [];
{
  let off = 84;
  for (let i = 0; i < n; i++) {
    off += 12;
    T.push([buf.readFloatLE(off), buf.readFloatLE(off + 4), buf.readFloatLE(off + 8),
            buf.readFloatLE(off + 12), buf.readFloatLE(off + 16), buf.readFloatLE(off + 20),
            buf.readFloatLE(off + 24), buf.readFloatLE(off + 28), buf.readFloatLE(off + 32)]);
    off += 38;
  }
}

function hits(x, z) {
  const ys = [];
  for (const t of T) {
    const ax = t[0], ay = t[1], az = t[2], bx = t[3], by = t[4], bz = t[5], cx = t[6], cy = t[7], cz = t[8];
    const den = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
    if (Math.abs(den) < 1e-12) continue;
    const w1 = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / den;
    const w2 = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / den;
    const w3 = 1 - w1 - w2;
    if (w1 < -1e-9 || w2 < -1e-9 || w3 < -1e-9) continue;
    ys.push(w1 * ay + w2 * by + w3 * cy);
  }
  ys.sort((a, b) => b - a);
  const out = [];
  for (const y of ys) if (!out.length || Math.abs(out[out.length - 1] - y) > 0.05) out.push(y);
  return out;
}

const TOP = 1078.365;
const pts = [
  ['槽中心', 308.75, 535.0],
  ['圆盘中心位', 308.75, 535.75],
  ['销1', 307, 506],
  ['销2', 308, 564],
  ['板左上', 285, 500],
  ['板右上', 332, 500],
  ['板左下', 285, 570],
  ['板右下', 332, 570],
  ['缝中心', 308, 536],
  ['缝左', 280, 536],
  ['缝右', 338, 536],
  ['槽上臂中心', 308, 505],
  ['槽下臂中心', 308, 570],
  ['槽外沿 x288', 288, 535],
  ['槽外沿 x330', 330, 535],
];
console.log('台面顶 = ' + TOP + '，下面列出各点竖直射线交点（相对台面 mm）');
for (const [nm, x, z] of pts) {
  const ys = hits(x, z);
  console.log(nm.padEnd(12, ' ') + `(${x}, ${z}) → ` +
    (ys.length ? ys.map(y => (y - TOP).toFixed(1)).join(' | ') : '（无面 · 完全贯穿）'));
}
