// 吸盘「静置装配」版 STL → GLB（第 112 轮：把吸盘装进末端放置台中间的空位）
// ---------------------------------------------------------------------------
// 输入：D:/WorkBuddy/芯片/吸盘.stl（mm，与 末端放置台平面.STL 同一套 CAD 坐标）
//       已复制到 models/cup_src.stl（与第 105 轮那份 MD5 完全一致 bfb469e6…）
// 输出：models/cup_seated.glb（2 件网格：橡胶吸嘴 + 铝件，静置在台上，不进任何骨架）
//
// 一、与第 105 轮 models/cup.glb 的区别
//   cup.glb 是「挂 J6 用」的版本：原点被搬到了吸嘴面中心、几何朝 −Y，
//   它的位置由 FlowAction 的 VAC_POS 决定（那是机械臂取放用的流程锚点）。
//   本轮要的是「按实体位置坐在台面坑里」，所以直接用 STL 自己的坐标 + 一个平移量，
//   与第 111 轮夹爪（models/grip_seated.glb）完全同一套做法。
//
// 二、平移量怎么定的（三条实测依据，不是估的）
//   吸盘 STL      x 0.015~49.985   y 975.914~1081.365   z 496.999~576.999
//                 轴线 (x 25.00, z 537.00)，件高 105.45 mm
//   末端放置台平面 x 0~362.2619     y 881.365~1078.365   z 445.6414~625.6415
//                 → x / z 同一坐标系，y 同空间（吸盘顶 1081.365 = 台面 +3.000 mm）
//
//   中间空位实测（tools/qa/_scratch/round112/_hmap.js、_center.js，1 mm 高度图）：
//     · 坑口外沿    x 178~242（64 宽）  z 486~586（100 长）   → 中心 (209.3, 537.0)
//     · 坑底平面    x 186~232（46 宽）  z 496~577（81 长）    → 中心 (209, 536.5)，标高 −12
//     · 坑壁        45° 斜壁（坑口 0 → 坑底 −12），无台阶
//     · 中央通孔    x 188~230（42）     z 512~562（50）       → 中心 (209, 537)，完全贯穿
//     · 全宽横缝    z 522~550（28），贯穿整张台面
//     · 两枚 φ6 定位销 (x 208.8, z 507) / (x 209.0, z 567)，**销顶 = 台面标高**
//
//   → 席位中心取 (209.15, 537.00)。吸盘轴线 (25.00, 537.00)
//     所以 TX = 209.15 − 25.00 = 184.15 mm，TZ = 0。
//
//   TY：用竖直射线做干涉求解（tools/qa/_scratch/round112/_fit.js，
//       吸盘 3,318 根采样柱 × 台体 topY）：
//         ty = 0     → 最小间隙 0.00 mm（吸盘底板正好落在坑底 −12.0）
//         ty = +1    → 全柱无干涉
//       也就是说**这份 STL 的 y 本来就是「坐在坑底」的标高**（与夹爪 TY=0 同理）。
//       取 TY = +0.3：底板抬 0.3 mm，既避免与坑底 −12 共面 z-fighting，
//       又不影响「坐进去」的观感（台面 2.1202，坑底 2.0909）。
//
// 材质：沿用第 105 轮 cup.glb 的两段分色（橡胶吸嘴 / 铝件），口径完全一致。
//
// 用法：node tools/cup_seat_from_stl.js
//   环境变量：TX / TY / TZ（mm）可临时改平移量，默认 184.15 / 0.3 / 0
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'models/cup_src.stl');
const DST = path.join(ROOT, 'models/cup_seated.glb');

const S = 2.386016545956327e-3;
const SY0 = 881.365, SZ0 = 445.6414490;
const OX = -0.9413, OY = 1.6502, OZ = 0.6526;
const TX = process.env.TX !== undefined ? +process.env.TX : 184.15;
const TY = process.env.TY !== undefined ? +process.env.TY : 0.3;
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
  off += 38;
  T.push(t);
}

// 轴线 / 包围盒（局部 mm）
let mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
for (const t of T) for (const p of t) for (let a = 0; a < 3; a++) {
  if (p[a] < mn[a]) mn[a] = p[a];
  if (p[a] > mx[a]) mx[a] = p[a];
}
let sx = 0, sz = 0, cnt = 0;
for (const t of T) for (const p of t) if (p[1] < mn[1] + 2) { sx += p[0]; sz += p[2]; cnt++; }
const AX = { x: sx / cnt, z: sz / cnt };
console.log('STL ' + nTri + ' 面');
console.log('局部包围盒 ' + mn.map(v => v.toFixed(3)).join(', ') + ' ~ ' + mx.map(v => v.toFixed(3)).join(', '));
console.log('轴线 x=' + AX.x.toFixed(3) + ' z=' + AX.z.toFixed(3) + '   件高 ' + (mx[1] - mn[1]).toFixed(2) + ' mm');
console.log('平移 TX/TY/TZ = ' + TX + ' / ' + TY + ' / ' + TZ + ' mm');

// ============================ 材质分段（与 cup_from_stl.js 完全一致）============================
// y < 24 mm（相对吸嘴面）→ 橡胶；其余 → 铝件。
// 边界只落在吸嘴颈的小圆柱上，不会穿过任何大三角扇（第 105 轮踩过黑白锯齿的坑）。
const MOUTH_Y = mn[1];
const BANDS = [
  { key: 'rubber', cn: '橡胶吸嘴', test: y => y < MOUTH_Y + 24 },
  { key: 'alu', cn: '吸盘体', test: () => true },
];
const bandOf = cy => { for (const b of BANDS) if (b.test(cy)) return b.key; return 'alu'; };
const groups = new Map();
for (const t of T) {
  const cy = (t[0][1] + t[1][1] + t[2][1]) / 3;
  const k = bandOf(cy);
  if (!groups.has(k)) groups.set(k, []);
  groups.get(k).push(t);
}

// ============================ 建网格（焊接 + cos40° 光滑组）============================
const Q = 1e4, DOT_MIN = 0.77;
function buildMesh(triList) {
  const pos = [], nrm = [], idx = [];
  const acc = new Map();
  for (const t of triList) {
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
  return { P, N, I: new Uint32Array(idx) };
}

const MAT = {
  rubber: { name: 'CUP_橡胶', base: [0.0085, 0.0090, 0.0100, 1], metal: 0.0, rough: 0.90 },
  alu: { name: 'CUP_铝件', base: [0.80, 0.82, 0.85, 1], metal: 0.22, rough: 0.46 },
};
const ORDER = ['alu', 'rubber'];
const parts = [];
for (const key of ORDER) {
  const list = groups.get(key);
  if (!list || !list.length) continue;
  parts.push({ key, cn: BANDS.find(b => b.key === key).cn, geo: buildMesh(list) });
}

// ============================ GLB 写出 ============================
const chunks = [], views = [], accessors = [], meshes = [], nodes = [];
let len = 0;
function addView(b, target) {
  const pad = (4 - (len % 4)) % 4;
  if (pad) { chunks.push(Buffer.alloc(pad)); len += pad; }
  const o = len;
  chunks.push(b); len += b.length;
  views.push({ buffer: 0, byteOffset: o, byteLength: b.length, target });
  return views.length - 1;
}
const matIndex = {}, materials = [];
for (const key of ORDER) {
  matIndex[key] = materials.length;
  const m = MAT[key];
  materials.push({
    name: m.name,
    pbrMetallicRoughness: { baseColorFactor: m.base, metallicFactor: m.metal, roughnessFactor: m.rough },
    doubleSided: true,
  });
}
for (const p of parts) {
  const { P, N, I } = p.geo;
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
  meshes.push({ name: 'VAC_SEATED_' + p.key.toUpperCase(), primitives: [{ attributes: { POSITION: aPos, NORMAL: aNrm }, indices: aIdx, material: matIndex[p.key], mode: 4 }] });
  nodes.push({ mesh: meshes.length - 1, name: '末端放置台_吸盘01_' + p.key, extras: { cn: '吸盘' } });
}
const tail = Buffer.alloc((4 - (len % 4)) % 4);
if (tail.length) { chunks.push(tail); len += tail.length; }
const binBuf = Buffer.concat(chunks);
const gltf = {
  asset: { version: '2.0', generator: 'cup_seat_from_stl.js' },
  scene: 0, scenes: [{ nodes: nodes.map((_, i) => i) }],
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

// ============================ 报告 ============================
console.log('\n' + 'mesh'.padEnd(22) + '材质'.padEnd(12) + '面数'.padStart(9) + '顶点'.padStart(9));
let ymin = 1e9, ymax = -1e9, wx0 = 1e9, wx1 = -1e9, wz0 = 1e9, wz1 = -1e9;
for (const p of parts) {
  const g = p.geo;
  for (let i = 0; i < g.P.length; i += 3) {
    if (g.P[i + 1] < ymin) ymin = g.P[i + 1];
    if (g.P[i + 1] > ymax) ymax = g.P[i + 1];
    if (g.P[i] < wx0) wx0 = g.P[i]; if (g.P[i] > wx1) wx1 = g.P[i];
    if (g.P[i + 2] < wz0) wz0 = g.P[i + 2]; if (g.P[i + 2] > wz1) wz1 = g.P[i + 2];
  }
  console.log(p.key.padEnd(22) + p.cn.padEnd(12) + String(g.I.length / 3).padStart(9) + String(g.P.length / 3).padStart(9));
}
const TOP = 2.1202;
console.log('\n世界包围盒 ' + wx0.toFixed(4) + ', ' + ymin.toFixed(4) + ', ' + wz0.toFixed(4)
  + ' ~ ' + wx1.toFixed(4) + ', ' + ymax.toFixed(4) + ', ' + wz1.toFixed(4));
console.log('台面 2.1202 → 吸盘顶 ' + ymax.toFixed(4) + '（高出 ' + ((ymax - TOP) / S).toFixed(2) + ' mm）');
console.log('吸盘底 ' + ymin.toFixed(4) + '（台面下 ' + ((TOP - ymin) / S).toFixed(2) + ' mm；坑底 2.0909）');
console.log('轴线世界坐标 x ' + ((-0.9413 + (AX.x + TX) * S).toFixed(4)) + '  z ' + ((0.6526 + (AX.z + TZ - SZ0) * S).toFixed(4))
  + '（第 105 轮实测旧位 −0.4425 / 0.871）');
console.log('输出 ' + DST + '  ' + (fs.statSync(DST).size / 1048576).toFixed(2) + ' MB');
