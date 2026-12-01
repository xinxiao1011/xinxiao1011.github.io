// 夹爪「静置装配」版 STL → GLB（第 111 轮：把夹爪装进末端放置台最右边的空位）
// ---------------------------------------------------------------------------
// 输入：D:/WorkBuddy/芯片/夹爪.STL（mm，与 末端放置台平面.STL 同一套 CAD 坐标）
//       已复制到 models/grip_src.stl（与第 105 轮那份 MD5 一致）
// 输出：models/grip_seated.glb（1 件网格，静置在台上，不进任何骨架）
//
// 一、为什么用 STL 原始坐标（而不是 grip.glb）
//   models/grip.glb 是第 105 轮烘的「挂 J6 用」版本，原点被改成了安装面中心、几何向 −Y。
//   本轮要的是「按实体位置摆在台上」，所以直接用 STL 自己的坐标 + 一个平移量。
//
// 二、平移量怎么定的（实测依据，不是估的）
//   夹爪 STL      x 0~50          y 942.398~1081.365   z 495.688~576.688
//   末端放置台平面 x 0~362.2619    y 881.365~1078.365   z 445.6414~625.6415
//   → x / z 与台同一坐标系，y 也同空间（夹爪顶 1081.365 比台面 1078.365 高 3.000 mm）
//
//   右侧空位实测（tools/qa/_scratch/round111/_pass.js、_seams.js）：
//     · 跑道形沉槽  x 276~340   z 486~584   深 13 mm（槽底 −13）
//     · 中央贯通孔  x 280~338   z 518~558
//     · 全宽横向通槽 z 522~550
//     · 两枚 φ6 定位销 (x≈309, z≈505) / (x≈309, z≈565)，销顶 = 台面
//
//   夹爪顶板（哑铃形）x 0.5~49.5 / z 496~575.5，中心 (25.0, 535.75)；
//   槽中心 (308, 535) → TX = 308 − 25 = 283 mm 附近。
//
//   旧台（末端放置台.STL）上那具「Ø48 圆凸台」第 108 轮实测：圆心世界 (x −0.205, z 0.8675)
//   = 本坐标 (308.5, 535.70)，顶 2.1274（= 台面 +3.0 mm）。而这正是夹爪顶部圆盘的位置与高度！
//   → 说明该夹爪原本就装在**右侧这一位**，TX = 308.5 − 25 = 283.5，TY = 0，TZ = −0.05 ≈ 0。
//   又：夹爪最低点 y 942.398 → 世界 1.7958，与第 108 轮在台板腹下扫到的悬垂件
//   y 1.79~1.95 / z 0.772~0.796 完全吻合，进一步印证 TY = 0。
//
// 用法：node tools/grip_seat_from_stl.js
//   环境变量：TX / TY / TZ（mm）可临时改平移量，默认 283.5 / 0 / 0
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'models/grip_src.stl');
const DST = path.join(ROOT, 'models/grip_seated.glb');

const S = 2.386016545956327e-3;
const SY0 = 881.365, SZ0 = 445.6414490;
const OX = -0.9413, OY = 1.6502, OZ = 0.6526;
const TX = process.env.TX !== undefined ? +process.env.TX : 283.5;
const TY = process.env.TY !== undefined ? +process.env.TY : 0;
const TZ = process.env.TZ !== undefined ? +process.env.TZ : 0;
const toW = (x, y, z) => [OX + (x + TX) * S, OY + (y + TY - SY0) * S, OZ + (z + TZ - SZ0) * S];

// ============================ 读 STL ============================
const buf = fs.readFileSync(SRC);
const nTri = buf.readUInt32LE(80);
const T = [];
let off = 84;
for (let i = 0; i < nTri; i++) {
  off += 12;
  const t = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (let k = 0; k < 3; k++) for (let a = 0; a < 3; a++) t[k][a] = buf.readFloatLE(off + (k * 3 + a) * 4);
  off += 36 + 2;
  T.push(t);
}
let mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
for (const t of T) for (const p of t) {
  const w = toW(p[0], p[1], p[2]);
  for (let a = 0; a < 3; a++) { if (w[a] < mn[a]) mn[a] = w[a]; if (w[a] > mx[a]) mx[a] = w[a]; }
}
console.log('STL', nTri, '面  平移 TX/TY/TZ =', TX, TY, TZ, 'mm');
console.log('世界包围盒', mn.map(v => v.toFixed(4)).join(', '), '~', mx.map(v => v.toFixed(4)).join(', '));
console.log('台面顶 2.1202 → 夹爪顶 ' + mx[1].toFixed(4) + '（高出 ' + ((mx[1] - 2.1202) / S).toFixed(2) + ' mm）');
console.log('夹爪底 ' + mn[1].toFixed(4) + '（台面下 ' + ((2.1202 - mn[1]) / S).toFixed(2) + ' mm）');

// ============================ 建网格（焊接 + 按夹角分光滑组）============================
const Q = 1e4, DOT_MIN = 0.77;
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
    const w = toW(p[0], p[1], p[2]);
    const key = Math.round(w[0] * Q) + ',' + Math.round(w[1] * Q) + ',' + Math.round(w[2] * Q);
    let list = acc.get(key);
    if (!list) { list = []; acc.set(key, list); }
    let hit = null;
    for (const e of list) {
      const l2 = Math.hypot(e.nx, e.ny, e.nz) || 1;
      if ((e.nx * nx + e.ny * ny + e.nz * nz) / l2 > DOT_MIN) { hit = e; break; }
    }
    if (!hit) {
      hit = { out: pos.length / 3, nx, ny, nz };
      pos.push(w[0], w[1], w[2]);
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
  name: 'GRIP_铝件',
  pbrMetallicRoughness: { baseColorFactor: [0.78, 0.80, 0.83, 1], metallicFactor: 0.24, roughnessFactor: 0.42 },
  doubleSided: true,
}];
const meshes = [{ name: 'GRIP_SEATED', primitives: [{ attributes: { POSITION: aPos, NORMAL: aNrm }, indices: aIdx, material: 0, mode: 4 }] }];
const nodes = [{ mesh: 0, name: '末端放置台_夹爪01', extras: { cn: '夹爪' } }];

const tail = Buffer.alloc((4 - (len % 4)) % 4);
if (tail.length) { chunks.push(tail); len += tail.length; }
const binBuf = Buffer.concat(chunks);
const gltf = {
  asset: { version: '2.0', generator: 'grip_seat_from_stl.js' },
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
console.log('GLB 包围盒', vmin.map(v => v.toFixed(4)).join(', '), '~', vmax.map(v => v.toFixed(4)).join(', '));
