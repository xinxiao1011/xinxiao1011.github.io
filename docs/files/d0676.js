// 第 107 轮：解析 place_table.glb 做竖直射线柱状剖面（看当前/改后的真实标高）
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../../../..');
const GLB = path.join(ROOT, 'models/place_table.glb');
const buf = fs.readFileSync(GLB);
let p = 12, json = null, bin = null;
while (p < buf.length) {
  const len = buf.readUInt32LE(p), type = buf.readUInt32LE(p + 4);
  const body = buf.subarray(p + 8, p + 8 + len);
  if (type === 0x4E4F534A) json = JSON.parse(body.toString('utf8'));
  else if (type === 0x004E4942) bin = body;
  p += 8 + len;
}
function acc(i) {
  const a = json.accessors[i], bv = json.bufferViews[a.bufferView];
  const off = (bv.byteOffset || 0) + (a.byteOffset || 0);
  const n = a.count, comp = a.type === 'VEC3' ? 3 : 1;
  const Ctor = a.componentType === 5126 ? Float32Array : a.componentType === 5125 ? Uint32Array : Uint16Array;
  return { arr: new Ctor(bin.buffer, bin.byteOffset + off, n * comp), n, comp };
}
const prim = json.meshes[0].primitives[0];
const P = acc(prim.attributes.POSITION), I = acc(prim.indices);
const T = [];
for (let i = 0; i < I.n; i += 3) {
  const a = I.arr[i], b = I.arr[i + 1], c = I.arr[i + 2];
  T.push([[P.arr[a * 3], P.arr[a * 3 + 1], P.arr[a * 3 + 2]],
          [P.arr[b * 3], P.arr[b * 3 + 1], P.arr[b * 3 + 2]],
          [P.arr[c * 3], P.arr[c * 3 + 1], P.arr[c * 3 + 2]]]);
}
const S = 2.386016545956327e-3, TOP = 2.1202;
const mmy = y => (y - TOP) / S;
console.log('GLB 三角形', T.length, ' 包围盒', json.accessors[prim.attributes.POSITION].min.map(v => v.toFixed(4)).join(','), '~', json.accessors[prim.attributes.POSITION].max.map(v => v.toFixed(4)).join(','));

const cols = (x, z) => {
  const ys = [];
  for (const [a, b, c] of T) {
    const den = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2]);
    if (Math.abs(den) < 1e-15) continue;
    const w1 = ((b[2] - c[2]) * (x - c[0]) + (c[0] - b[0]) * (z - c[2])) / den;
    const w2 = ((c[2] - a[2]) * (x - c[0]) + (a[0] - c[0]) * (z - c[2])) / den;
    const w3 = 1 - w1 - w2;
    if (w1 < -1e-9 || w2 < -1e-9 || w3 < -1e-9) continue;
    ys.push(w1 * a[1] + w2 * b[1] + w3 * c[1]);
  }
  ys.sort((p2, q) => q - p2);
  const out = [];
  for (const y of ys) if (!out.length || Math.abs(out[out.length - 1] - y) > 1.5e-4) out.push(y);
  return out;
};
function dump(label, pts) {
  console.log('\n### ' + label + '（mm，括号内为相对台面 2.1202 的 mm）');
  for (const [x, z] of pts) {
    const ys = cols(x, z);
    console.log('x ' + x.toFixed(4) + ' z ' + z.toFixed(4) + '  →  ' + (ys.map(y => mmy(y).toFixed(1) + '(' + ((y - TOP) / S).toFixed(1) + ')').join(' | ') || '（无面）'));
  }
}
const XS = -0.4425, ZS = 0.871;
dump('吸盘位 z 向', [[XS, 0.790], [XS, 0.805], [XS, 0.830], [XS, 0.850], [XS, 0.871], [XS, 0.890], [XS, 0.910], [XS, 0.930], [XS, 0.945], [XS, 0.960]]);
dump('吸盘位 x 向', [[-0.560, ZS], [-0.5450, ZS], [-0.520, ZS], [-0.500, ZS], [-0.480, ZS], [XS, ZS], [-0.400, ZS], [-0.385, ZS], [-0.370, ZS], [-0.350, ZS], [-0.330, ZS]]);
dump('吸盘位外围', [[-0.575, 0.800], [-0.310, 0.800], [-0.575, 0.950], [-0.310, 0.950], [-0.4425, 0.780], [-0.4425, 0.975], [-0.580, 0.871], [-0.300, 0.871]]);
dump('夹爪位对照', [[-0.2025, 0.9155], [-0.2025, 0.860], [-0.2025, 0.970], [-0.260, 0.9155], [-0.145, 0.9155]]);
