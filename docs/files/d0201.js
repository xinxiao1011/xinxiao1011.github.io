// 末端放置台「平面」版 STL → GLB（第 109 轮：整台换成用户新导出的 末端放置台平面.STL）
// ---------------------------------------------------------------------------
// 输入：D:/WorkBuddy/芯片/末端放置台平面.STL（mm，222,256 面）→ 已复制到 models/plane_src.stl
// 输出：models/place_plane.glb（1 件网格，材质 = 主模型的 新_深灰件）
//
// 一、坐标映射
//   旧台（末端放置台.STL）    x 0~362.2619  y 0~200.0008        z 445.6414~625.6415
//   新台（末端放置台平面.STL）x 0~362.2619  y 881.365~1078.365  z 445.6414~625.6415
//   → x / z 完全一样，只有 y 整体抬了 881.365 mm（同一套 CAD 装配里换了位置）。
//   所以映射就是：把 y 减去 881.365 再用旧台那套 mm→世界换算：
//     S  = 2.386016545956327e-3     1 实机 mm = 0.0023860 世界单位
//     W  = [OX + x*S, OY + (y-881.365)*S, OZ + (z-445.6414490)*S]
//   代入包围盒自检：x −0.9413~−0.0769（宽 0.86435 = 362.2619 mm ✓）
//                   y  1.6502~ 2.1202（高 0.47005 = 197.000 mm ✓，台面顶 2.1202）
//                   z  0.6526~ 1.0821（深 0.42948 = 180.000 mm ✓）
//   六面与旧台的台面/台腿完全重合 —— 也就是「同一个位置」。
//
// 二、与旧脚本的区别
//   旧台 STL 里混进了旧吸盘 / 旧固定盘 / 旧夹爪，所以要离线挖三刀、还要补坑底板。
//   这块「平面」件是干净的一块台板（台面平坦、无穴位、无安装座），一个面都不用挖。
//
// 用法：node tools/plane_from_stl.js
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'models/plane_src.stl');
const DST = path.join(ROOT, 'models/place_plane.glb');

const S = 2.386016545956327e-3;
const SY0 = 881.365, SZ0 = 445.6414490;
const OX = -0.9413, OY = 1.6502, OZ = 0.6526;
const toW = (x, y, z) => [OX + x * S, OY + (y - SY0) * S, OZ + (z - SZ0) * S];

const buf = fs.readFileSync(SRC);
const nTri = buf.readUInt32LE(80);
const T = [];
let off = 84;
for (let i = 0; i < nTri; i++) {
  off += 12;
  const t = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (let k = 0; k < 3; k++) {
    t[k] = toW(buf.readFloatLE(off + k * 12), buf.readFloatLE(off + k * 12 + 4), buf.readFloatLE(off + k * 12 + 8));
  }
  off += 38;
  T.push(t);
}
let mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
for (const t of T) for (const p of t) for (let a = 0; a < 3; a++) {
  if (p[a] < mn[a]) mn[a] = p[a];
  if (p[a] > mx[a]) mx[a] = p[a];
}
console.log('STL', nTri, '面');
console.log('世界包围盒', mn.map(v => v.toFixed(4)).join(', '), '~', mx.map(v => v.toFixed(4)).join(', '));
console.log('尺寸 mm', [0, 1, 2].map(a => ((mx[a] - mn[a]) / S).toFixed(2)).join(' × '));

// ============================ 建网格（按夹角平滑法线）============================
const Q = 1e4, DOT_MIN = 0.77;                 // 焊接 0.1 µm；cos40° 分光滑组
const pos = [], nrm = [], idx = [];
const acc = new Map();
for (const t of T) {
  const [a, b, c] = t;
  const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
  const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
  let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
  const L = Math.hypot(nx, ny, nz) || 1;
  nx /= L; ny /= L; nz /= L;
  const ids = [];
  for (const p of t) {
    const key = Math.round(p[0] * Q) + ',' + Math.round(p[1] * Q) + ',' + Math.round(p[2] * Q);
    let list = acc.get(key);
    if (!list) { list = []; acc.set(key, list); }
    let hit = null;
    for (const e of list) {
      const l2 = Math.hypot(e.nx, e.ny, e.nz) || 1;
      if ((e.nx * nx + e.ny * ny + e.nz * nz) / l2 > DOT_MIN) { hit = e; break; }
    }
    if (!hit) {
      hit = { out: pos.length / 3, nx, ny, nz };
      pos.push(p[0], p[1], p[2]);
      nrm.push(nx, ny, nz);
      list.push(hit);
    } else { hit.nx += nx; hit.ny += ny; hit.nz += nz; }
    ids.push(hit.out);
  }
  idx.push(ids[0], ids[1], ids[2]);
}
const P = new Float32Array(pos), N = new Float32Array(nrm);
for (let i = 0; i < N.length; i += 3) {
  const l = Math.hypot(N[i], N[i + 1], N[i + 2]) || 1;
  N[i] /= l; N[i + 1] /= l; N[i + 2] /= l;
}
const I = new Uint32Array(idx);
console.log('焊接后顶点', P.length / 3, ' 三角形', I.length / 3);

// ============================ GLB 写出 ============================
const chunks = [], views = [], accessors = [];
let len = 0;
function addView(b, target) {
  const pad = (4 - (len % 4)) % 4;
  if (pad) { chunks.push(Buffer.alloc(pad)); len += pad; }
  const o = len;
  chunks.push(b); len += b.length;
  views.push({ buffer: 0, byteOffset: o, byteLength: b.length, target });
  return views.length - 1;
}
const vmin = [Infinity, Infinity, Infinity], vmax = [-Infinity, -Infinity, -Infinity];
for (let i = 0; i < P.length; i += 3) for (let k = 0; k < 3; k++) {
  if (P[i + k] < vmin[k]) vmin[k] = P[i + k];
  if (P[i + k] > vmax[k]) vmax[k] = P[i + k];
}
const small = P.length / 3 < 65536;
const iBuf = Buffer.alloc(I.length * (small ? 2 : 4));
for (let i = 0; i < I.length; i++) small ? iBuf.writeUInt16LE(I[i], i * 2) : iBuf.writeUInt32LE(I[i], i * 4);
const aPos = accessors.length;
accessors.push({ bufferView: addView(Buffer.from(P.buffer, P.byteOffset, P.byteLength), 34962), componentType: 5126, count: P.length / 3, type: 'VEC3', min: vmin, max: vmax });
const aNrm = accessors.length;
accessors.push({ bufferView: addView(Buffer.from(N.buffer, N.byteOffset, N.byteLength), 34962), componentType: 5126, count: N.length / 3, type: 'VEC3' });
const aIdx = accessors.length;
accessors.push({ bufferView: addView(iBuf, 34963), componentType: small ? 5123 : 5125, count: I.length, type: 'SCALAR' });

const materials = [{
  name: '新_深灰件',
  pbrMetallicRoughness: {
    baseColorFactor: [0.11928018927574158, 0.13286831974983215, 0.15106821060180664, 1],
    metallicFactor: 0.2,
    roughnessFactor: 0.52,
  },
  doubleSided: true,
}];
const meshes = [{ name: 'PLACE_TABLE', primitives: [{ attributes: { POSITION: aPos, NORMAL: aNrm }, indices: aIdx, material: 0, mode: 4 }] }];
const nodes = [{ mesh: 0, name: '工作台_工装01', extras: { cn: '末端放置台' } }];

const tail = Buffer.alloc((4 - (len % 4)) % 4);
if (tail.length) { chunks.push(tail); len += tail.length; }
const binBuf = Buffer.concat(chunks);
const gltf = {
  asset: { version: '2.0', generator: 'plane_from_stl.js' },
  scene: 0, scenes: [{ nodes: [0] }],
  nodes, meshes, materials,
  buffers: [{ byteLength: binBuf.length }], bufferViews: views, accessors,
};
let js = Buffer.from(JSON.stringify(gltf), 'utf8');
if (js.length % 4) js = Buffer.concat([js, Buffer.alloc(4 - (js.length % 4), 0x20)]);
const total = 12 + 8 + js.length + 8 + binBuf.length;
const head = Buffer.alloc(12);
head.write('glTF', 0, 'ascii'); head.writeUInt32LE(2, 4); head.writeUInt32LE(total, 8);
const jh = Buffer.alloc(8); jh.writeUInt32LE(js.length, 0); jh.writeUInt32LE(0x4E4F534A, 4);
const bh = Buffer.alloc(8); bh.writeUInt32LE(binBuf.length, 0); bh.writeUInt32LE(0x004E4942, 4);
fs.writeFileSync(DST, Buffer.concat([head, jh, js, bh, binBuf]));

console.log('\n输出', DST, (fs.statSync(DST).size / 1048576).toFixed(2), 'MB');
console.log('GLB 顶点', P.length / 3, ' / 三角形', I.length / 3, ' / 索引', small ? 'Uint16' : 'Uint32');
console.log('GLB 包围盒', vmin.map(v => v.toFixed(4)).join(', '), '~', vmax.map(v => v.toFixed(4)).join(', '));
