// 第 108 轮：指定若干条 z 线上的柱状剖面（列出每一层的标高，mm 相对台面）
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
for (const z of cfg.zs) {
  console.log('\n==== z = ' + z.toFixed(4));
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
      ys.push(w1 * a[1] + w2 * b[1] + w3 * c[1]);
    }
    ys.sort((p, q) => q - p);
    const u = [];
    for (const y of ys) if (!u.length || Math.abs(u[u.length - 1] - y) > 1.2e-4) u.push(y);
    console.log('  x ' + x.toFixed(4) + ' → ' + (u.length ? u.map(y => mm(y).toFixed(1)).join(' | ') : '（空）'));
  }
}
