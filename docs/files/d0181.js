// 吸盘 STL → GLB（末端放置台腹下那组真空吸盘的外形替换）
// ---------------------------------------------------------------------------
// 输入：D:/WorkBuddy/芯片/吸盘.stl（用户提供的实体件，mm，+Y 向上）
//       已复制到 models/cup_src.stl 供脚本读取
// 输出：models/cup.glb（4 件网格：橡胶吸嘴 / 镀铬连杆 / 缸体铝 / 深灰缸盖 + 铝安装支架）
//
// 坐标约定（这个文件最关键的一点）：
//   原点 = 吸嘴面中心（STL (25.00, 975.91, 537.00)），+Y = 件轴线向上指向安装板。
//   这样 Group 的 position 就是「吸附面」的坐标 —— FlowAction 的 VAC_POS 和
//   setVacMounted() 里 J6 局部 z 0.1063 都在说这一个点，不用再补偏移。
//
// 尺寸核对（实测 STL，与孪生体现场对得上）：
//   件高 105.45 mm，×2.386/1000 = 0.2515 世界单位
//   腹下空间：吸嘴面 1.8260（= VAC_POS.y）→ 顶面 2.0775，台板下表面实测 2.0775~2.0780
//   挂上法兰时：J6 局部 z 0.1063 → 世界 0.2536；0.2536 − 0.2515 = 0.0021，
//   即安装板顶面正好贴住 J6 法兰面（该面实测就在 j6 局部 z=0）—— 不是凑出来的，
//   是这台的流程本来就按实机 105 mm 的吸盘算的。
//
// 用法：node tools/cup_from_stl.js
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'models/cup_src.stl');
const DST = path.join(ROOT, 'models/cup.glb');

const K = 2.386016545956327;       // = Viewer.normalizeScale（1 实机 mm → 0.0023860 世界单位）
const MM = K / 1000;

// ============================ 读 STL ============================
const buf = fs.readFileSync(SRC);
const nTri = buf.readUInt32LE(80);
const TRIS = [];
let off = 84;
for (let i = 0; i < nTri; i++) {
  off += 12;                                   // 跳法向（STL 自带的法向不可信，后面重算）
  const t = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (let k = 0; k < 3; k++) for (let a = 0; a < 3; a++) t[k][a] = buf.readFloatLE(off + (k * 3 + a) * 4);
  off += 36 + 2;
  TRIS.push(t);
}
let mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
for (const t of TRIS) for (const p of t) for (let a = 0; a < 3; a++) {
  if (p[a] < mn[a]) mn[a] = p[a];
  if (p[a] > mx[a]) mx[a] = p[a];
}
// 轴线：最底部 2 mm 内顶点的 xz 均值（= 吸嘴面圆心）
let sx = 0, sz = 0, c = 0;
for (const t of TRIS) for (const p of t) if (p[1] < mn[1] + 2) { sx += p[0]; sz += p[2]; c++; }
const AX = { x: +(sx / c).toFixed(3), z: +(sz / c).toFixed(3), y: +mn[1].toFixed(3) };
const H = mx[1] - mn[1];
console.log('STL', nTri, '面  包围盒', mn.map(v => v.toFixed(2)).join(', '), '~', mx.map(v => v.toFixed(2)).join(', '));
console.log('轴线 x=' + AX.x + ' z=' + AX.z + '  吸嘴面 y=' + AX.y + '  件高 ' + H.toFixed(2) + ' mm');

// 换到「吸嘴面中心为原点」的模型坐标（mm，+Y 向上）
const toLocal = (p) => [p[0] - AX.x, p[1] - AX.y, p[2] - AX.z];

// ============================ 材质分段 ============================
// 按 (离吸嘴面高度 y, 离轴半径 r) 分带 —— STL 没有颜色，只能按实测轮廓切
// 只分两段：黑色橡胶吸嘴 + 其余整体镀铝。
// 【为什么不按高度多切几段】STL 里安装板下表面是一片三角扇，若把材料边界放在 y=93 mm
// 这类「正好穿过水平面」的位置，扇面上相邻三角会因质心落在边界两侧而被分到两种材质，
// 渲染出来就是一圈黑白相间的锯齿（第一版踩过）。现在的边界只落在吸嘴颈（r<6 mm 的
// 那一小段圆柱）上，不会切到任何大平面。
const BANDS = [
  { key: 'rubber', cn: '橡胶吸嘴', test: (y, r) => y < 24 },
  { key: 'alu', cn: '件体', test: () => true },
];
const bandOf = (ctr) => {
  const p = toLocal(ctr);
  const y = p[1], r = Math.hypot(p[0], p[2]);
  for (const b of BANDS) if (b.test(y, r)) return b.key;
  return 'alu';
};
const groups = new Map();     // key -> triList
for (const t of TRIS) {
  const ctr = [(t[0][0] + t[1][0] + t[2][0]) / 3, (t[0][1] + t[1][1] + t[2][1]) / 3, (t[0][2] + t[1][2] + t[2][2]) / 3];
  const k = bandOf(ctr);
  if (!groups.has(k)) groups.set(k, []);
  groups.get(k).push(t);
}

// ============================ 建网格（按夹角平滑法线）============================
const Q = 1e4;
const DOT_MIN = 0.77;                 // cos40°：同一光滑组，否则硬边
const xf = (x, y, z) => {
  const p = toLocal([x, y, z]);
  return [p[0] * MM, p[1] * MM, p[2] * MM];
};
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
      const key = Math.round(p[0] * Q) + ',' + Math.round(p[1] * Q) + ',' + Math.round(p[2] * Q);
      let list = acc.get(key);
      if (!list) { list = []; acc.set(key, list); }
      let hit = null;
      for (const e of list) {
        const l2 = Math.hypot(e.nx, e.ny, e.nz) || 1;
        if ((e.nx * nx + e.ny * ny + e.nz * nz) / l2 > DOT_MIN) { hit = e; break; }
      }
      if (!hit) {
        const w = xf(p[0], p[1], p[2]);
        pos.push(w[0], w[1], w[2]);
        nrm.push(nx, ny, nz);
        hit = { out: pos.length / 3 - 1, nx, ny, nz };
        list.push(hit);
      } else { hit.nx += nx; hit.ny += ny; hit.nz += nz; }
      ids.push(hit.out);
    }
    idx.push(ids[0], ids[1], ids[2]);
  }
  for (let i = 0; i < nrm.length; i += 3) {
    const l = Math.hypot(nrm[i], nrm[i + 1], nrm[i + 2]) || 1;
    nrm[i] /= l; nrm[i + 1] /= l; nrm[i + 2] /= l;
  }
  return { pos: new Float32Array(pos), nrm: new Float32Array(nrm), idx: new Uint32Array(idx) };
}

// 场景里没有环境贴图，纯金属（metalness 1）会渲染成近黑 —— 这里统一把金属度压到 0.2~0.55，
// 靠基色和粗糙度做出「铝 / 镀铬 / 橡胶 / 阳极黑」的层次，和机械臂那套材质口径一致。
const MAT = {
  rubber: { name: 'CUP_橡胶', base: [0.0085, 0.0090, 0.0100, 1], metal: 0.0, rough: 0.90 },
  chrome: { name: 'CUP_镀铬', base: [0.80, 0.82, 0.85, 1], metal: 0.55, rough: 0.28 },
  alu: { name: 'CUP_铝件', base: [0.80, 0.82, 0.85, 1], metal: 0.22, rough: 0.46 },
  dark: { name: 'CUP_深灰', base: [0.013, 0.014, 0.016, 1], metal: 0.28, rough: 0.52 },
};
const ORDER = ['alu', 'rubber'];
const parts = [];
for (const key of ORDER) {
  const list = groups.get(key);
  if (!list || !list.length) continue;
  const matKey = key;
  parts.push({ name: 'VAC_' + key.toUpperCase(), cn: BANDS.find(b => b.key === key).cn, matKey, geo: buildMesh(list) });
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
const matIndex = {};
const materials = [];
for (const key of Object.keys(MAT)) {
  matIndex[key] = materials.length;
  const m = MAT[key];
  materials.push({
    name: m.name,
    pbrMetallicRoughness: { baseColorFactor: m.base, metallicFactor: m.metal, roughnessFactor: m.rough },
    doubleSided: true,
  });
}
for (const p of parts) {
  const { pos, nrm, idx } = p.geo;
  const vmin = [Infinity, Infinity, Infinity], vmax = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < pos.length; i += 3) for (let k = 0; k < 3; k++) {
    if (pos[i + k] < vmin[k]) vmin[k] = pos[i + k];
    if (pos[i + k] > vmax[k]) vmax[k] = pos[i + k];
  }
  const small = pos.length / 3 < 65536;
  const iBuf = Buffer.alloc(idx.length * (small ? 2 : 4));
  for (let i = 0; i < idx.length; i++) small ? iBuf.writeUInt16LE(idx[i], i * 2) : iBuf.writeUInt32LE(idx[i], i * 4);
  const aPos = accessors.length;
  accessors.push({ bufferView: addView(Buffer.from(pos.buffer, pos.byteOffset, pos.byteLength), 34962), componentType: 5126, count: pos.length / 3, type: 'VEC3', min: vmin, max: vmax });
  const aNrm = accessors.length;
  accessors.push({ bufferView: addView(Buffer.from(nrm.buffer, nrm.byteOffset, nrm.byteLength), 34962), componentType: 5126, count: nrm.length / 3, type: 'VEC3' });
  const aIdx = accessors.length;
  accessors.push({ bufferView: addView(iBuf, 34963), componentType: small ? 5123 : 5125, count: idx.length, type: 'SCALAR' });
  meshes.push({ name: p.name, primitives: [{ attributes: { POSITION: aPos, NORMAL: aNrm }, indices: aIdx, material: matIndex[p.matKey], mode: 4 }] });
  nodes.push({ mesh: meshes.length - 1, name: p.name, extras: { cn: p.cn } });
}
const tail = Buffer.alloc((4 - (len % 4)) % 4);
if (tail.length) { chunks.push(tail); len += tail.length; }
const binBuf = Buffer.concat(chunks);
const gltf = {
  asset: { version: '2.0', generator: 'cup_from_stl.js' },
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
const pad = (v, n) => String(v).padEnd(n);
const padS = (v, n) => String(v).padStart(n);
console.log('\n' + pad('mesh', 16) + pad('材质', 12) + padS('面数', 9) + padS('顶点', 9) + padS('KB', 7));
let ymin = 1e9, ymax = -1e9, rmax = 0;
for (const p of parts) {
  const g = p.geo;
  for (let i = 0; i < g.pos.length; i += 3) {
    const y = g.pos[i + 1], r = Math.hypot(g.pos[i], g.pos[i + 2]);
    if (y < ymin) ymin = y; if (y > ymax) ymax = y; if (r > rmax) rmax = r;
  }
  console.log(pad(p.name, 16) + pad(p.cn, 12) + padS(g.idx.length / 3, 9) + padS(g.pos.length / 3, 9) + padS(((g.pos.byteLength + g.nrm.byteLength + g.idx.byteLength) / 1024).toFixed(0), 7));
}
console.log('件高 ' + (ymax - ymin).toFixed(4) + ' 世界单位（' + (H).toFixed(1) + ' mm × ' + MM.toFixed(7) + '）');
console.log('最大半径 ' + (rmax * 1000).toFixed(1) + ' 千分单位 = Ø' + (rmax * 2000 / MM).toFixed(0) + ' mm');
console.log('吸嘴面 y=0 → y ' + ymin.toFixed(4) + '（应为 0）');
console.log('输出', DST, (fs.statSync(DST).size / 1024).toFixed(0), 'KB');
console.log('\n装到腹下时（mouth y = 1.8260）顶面 y = ' + (1.8260 + ymax).toFixed(4) + '（台板下表面 2.0775）');
console.log('挂到法兰时（mouth = J6 下 0.2536）顶面距 J6 原点 = ' + (0.2536 - (ymax - ymin)).toFixed(4) + '（法兰面在 j6 局部 z=0）');
