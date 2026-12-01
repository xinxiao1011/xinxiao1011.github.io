// 第 108 轮：区域高度图（每格取最高面 / 最低面），输出 CSV 给 Python 上色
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
const TOP = 2.1202, mm = y => (y - TOP) / S;
const CELL = 0.02, B = new Map(), key = (i, k) => i * 100000 + k;
for (const t of T) {
  const xs = t.map(v => v[0]), zs = t.map(v => v[2]);
  const i0 = Math.floor(Math.min(...xs) / CELL), i1 = Math.floor(Math.max(...xs) / CELL);
  const k0 = Math.floor(Math.min(...zs) / CELL), k1 = Math.floor(Math.max(...zs) / CELL);
  for (let i = i0; i <= i1; i++) for (let k = k0; k <= k1; k++) {
    const kk = key(i, k); let l = B.get(kk); if (!l) { l = []; B.set(kk, l); } l.push(t);
  }
}
const cfg = JSON.parse(process.argv[2]);
const rows = [];
for (let z = cfg.z0; z <= cfg.z1 + 1e-9; z += cfg.step) {
  const row = [];
  for (let x = cfg.x0; x <= cfg.x1 + 1e-9; x += cfg.step) {
    const l = B.get(key(Math.floor(x / CELL), Math.floor(z / CELL)));
    const ys = [];
    if (l) for (const [a, b, c] of l) {
      const den = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2]);
      if (Math.abs(den) < 1e-15) continue;
      const w1 = ((b[2] - c[2]) * (x - c[0]) + (c[0] - b[0]) * (z - c[2])) / den;
      const w2 = ((c[2] - a[2]) * (x - c[0]) + (a[0] - c[0]) * (z - c[2])) / den;
      const w3 = 1 - w1 - w2;
      if (w1 < -1e-9 || w2 < -1e-9 || w3 < -1e-9) continue;
      const y = w1 * a[1] + w2 * b[1] + w3 * c[1];
      if (y < cfg.yMax) ys.push(mm(y));
    }
    row.push(ys.length ? Math.max(...ys) : -999);
  }
  rows.push(row);
}
const out = { x0: cfg.x0, x1: cfg.x1, z0: cfg.z0, z1: cfg.z1, step: cfg.step, rows };
fs.writeFileSync(path.join(__dirname, 'heightmap.json'), JSON.stringify(out));
console.log('rows', rows.length, 'cols', rows[0].length, 'step mm', (cfg.step / S).toFixed(1));
