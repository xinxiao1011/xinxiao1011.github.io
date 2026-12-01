// 第 107 轮：原始 STL 在吸盘位的「竖直射线柱状剖面」
// 对若干 (x,z) 采样点，列出该竖直射线与所有三角面的交点 y（世界），换成 mm
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../../../..');
const S = 2.386016545956327e-3, SZ0 = 445.6414490;
const OX = -0.9413, OY = 1.6502, OZ = 0.6526;
const toW = (x, y, z) => [OX + x * S, OY + y * S, OZ + (z - SZ0) * S];
const buf = fs.readFileSync(path.join(ROOT, 'models/plate_src.stl'));
const nTri = buf.readUInt32LE(80);
const T = [];
let off = 84;
for (let i = 0; i < nTri; i++) {
  off += 12;
  const t = [];
  for (let k = 0; k < 3; k++) t.push(toW(buf.readFloatLE(off + k * 12), buf.readFloatLE(off + k * 12 + 4), buf.readFloatLE(off + k * 12 + 8)));
  off += 36 + 2; T.push(t);
}
const mmY = y => (y - OY) / S;      // STL y 基准
const TOP = 2.1202;                 // 台面本体顶
const cols = (x, z) => {
  const ys = [];
  for (const t of T) {
    const [a, b, c] = t;
    const den = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2]);
    if (Math.abs(den) < 1e-15) continue;
    const w1 = ((b[2] - c[2]) * (x - c[0]) + (c[0] - b[0]) * (z - c[2])) / den;
    const w2 = ((c[2] - a[2]) * (x - c[0]) + (a[0] - c[0]) * (z - c[2])) / den;
    const w3 = 1 - w1 - w2;
    if (w1 < -1e-9 || w2 < -1e-9 || w3 < -1e-9) continue;
    ys.push(w1 * a[1] + w2 * b[1] + w3 * c[1]);
  }
  ys.sort((p, q) => q - p);
  // 合并相近高度
  const out = [];
  for (const y of ys) if (!out.length || Math.abs(out[out.length - 1] - y) > 1.5e-4) out.push(y);
  return out;
};
function dump(label, pts) {
  console.log('\n### ' + label);
  for (const [x, z] of pts) {
    const ys = cols(x, z);
    const desc = ys.map(y => (mmY(y)).toFixed(1) + ' (' + ((y - TOP) / S).toFixed(1) + ')').join('  |  ');
    console.log('x ' + x.toFixed(4) + ' z ' + z.toFixed(4) + '  →  ' + (desc || '（无面）'));
  }
}
const XS = -0.4425, ZS = 0.871;
console.log('台面本体顶 2.1202 → mm ' + mmY(TOP).toFixed(1) + '（下表括号 = 相对台面的 mm）');
dump('沿 z 中线 x=' + XS, [[XS, 0.79], [XS, 0.805], [XS, 0.815], [XS, 0.83], [XS, 0.845], [XS, 0.871], [XS, 0.90], [XS, 0.915], [XS, 0.93], [XS, 0.945], [XS, 0.96]]);
dump('沿 x 中线 z=' + ZS, [[-0.56, ZS], [-0.545, ZS], [-0.52, ZS], [-0.50, ZS], [-0.48, ZS], [-0.4425, ZS], [-0.40, ZS], [-0.385, ZS], [-0.37, ZS], [-0.35, ZS], [-0.33, ZS]]);
dump('坑四角探测', [[-0.555, 0.800], [-0.330, 0.800], [-0.555, 0.945], [-0.330, 0.945], [-0.575, 0.871], [-0.310, 0.871], [-0.4425, 0.785], [-0.4425, 0.975]]);
dump('夹爪位对照', [[-0.2025, 0.9155], [-0.2025, 0.86], [-0.2025, 0.97], [-0.26, 0.9155], [-0.145, 0.9155], [-0.24, 0.86], [-0.165, 0.965]]);
