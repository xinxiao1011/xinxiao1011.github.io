// 夹爪 STL → GLB（末端放置台腹下那具「夹爪」的外形替换，第 102 轮）
// ---------------------------------------------------------------------------
// 输入：D:/WorkBuddy/芯片/夹爪.STL（用户提供的实体件，mm，+Y 向上）
//       已复制到 models/grip_src.stl 供脚本读取
// 输出：models/grip.glb（3 个部件 × 2 种材质：本体 / 爪指 N / 爪指 P，爪块下半段压深色）
//
// 坐标约定（最关键的一点）：
//   原点 = **安装面中心**（顶端 48×48 安装板的上表面，STL (25.00, 1081.37, 535.69)）。
//   几何全部向 −Y 长 —— 与 FlowAction 里 FLOW_TOOL 那个 Group 的口径一致：
//   Group 的 position 就是「法兰贴合面」，站里静止时贴在台板下表面（y 2.0745），
//   挂上机械臂时贴住 J6 法兰。
//
// 尺寸（实测 STL）：
//   本体 50.00 × 81.00 × 133.97 mm，加顶上 5 mm 安装板 → 总高 138.97 mm
//   两爪指自然内距 50 mm —— 盒子外廓 110（世界千分单位）= 46 mm 实机，正好夹得下，
//   所以爪指只需要 ±5 mm 的微动（见 flowaction.js 里 GRIP_GAP0 的注释）。
//
// 用法：node tools/grip_from_stl.js
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'models/grip_src.stl');
const DST = path.join(ROOT, 'models/grip.glb');

const K = 2.386016545956327;       // = Viewer.normalizeScale（1 实机 mm → 0.0023860 世界单位）
const MM = K / 1000;

// ============================ 读 STL ============================
const buf = fs.readFileSync(SRC);
const nTri = buf.readUInt32LE(80);
const TRIS = [];
let off = 84;
for (let i = 0; i < nTri; i++) {
  off += 12;                                   // 跳法向（STL 自带法向不可信，后面重算）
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
console.log('STL', nTri, '面  包围盒', mn.map(v => v.toFixed(2)).join(', '), '~', mx.map(v => v.toFixed(2)).join(', '));

// 安装面 = 最顶那一层（48×48 安装板）的包围盒中心
const TOP = mx[1] - 5.3;
let px0 = 1e9, px1 = -1e9, pz0 = 1e9, pz1 = -1e9;
for (const t of TRIS) for (const p of t) if (p[1] > TOP) {
  if (p[0] < px0) px0 = p[0]; if (p[0] > px1) px1 = p[0];
  if (p[2] < pz0) pz0 = p[2]; if (p[2] > pz1) pz1 = p[2];
}
const ORI = { x: (px0 + px1) / 2, y: mx[1], z: (pz0 + pz1) / 2 };
const H = mx[1] - mn[1];
console.log('安装板 x', px0.toFixed(2), '~', px1.toFixed(2), ' z', pz0.toFixed(2), '~', pz1.toFixed(2));
console.log('原点（安装面中心）= ' + ORI.x.toFixed(3) + ', ' + ORI.y.toFixed(3) + ', ' + ORI.z.toFixed(3) + '   总高 ' + H.toFixed(2) + ' mm');

const toLocal = (p) => [p[0] - ORI.x, p[1] - ORI.y, p[2] - ORI.z];

// ============================ 分段 ============================
// 爪指与本体在 y = 1005.4 断开（实测：本体底横梁的下表面就在这一层，爪指从它下面挂下来）。
// 爪块下半段（y < 976，实测肩台在 978.6）压深色 —— 与站里其它夹爪的「深色爪垫」一致，
// 边界落在肩台下面 2.6 mm，不会切到任何水平大平面。
const CUT_Y = 993.0;
const PAD_Y = 976.0;
const ZC = ORI.z;
const partOf = (ctr) => {
  const p = toLocal(ctr);
  if (p[1] + ORI.y >= CUT_Y) return 'BODY';
  return p[2] < 0 ? 'FINGER_N' : 'FINGER_P';
};
const matOf = (ctr) => (ctr[1] < PAD_Y ? 'pad' : 'alu');

const groups = new Map();     // `${part}|${mat}` -> triList
for (const t of TRIS) {
  const ctr = [(t[0][0] + t[1][0] + t[2][0]) / 3, (t[0][1] + t[1][1] + t[2][1]) / 3, (t[0][2] + t[1][2] + t[2][2]) / 3];
  const k = partOf(ctr) + '|' + matOf(ctr);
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

// 场景无环境贴图：纯金属会渲染成近黑，金属度统一压到 0.2~0.5，靠基色/粗糙度做层次
const MAT = {
  alu: { name: 'GRIP_铝件', base: [0.78, 0.80, 0.83, 1], metal: 0.24, rough: 0.42 },
  pad: { name: 'GRIP_爪垫', base: [0.055, 0.060, 0.068, 1], metal: 0.55, rough: 0.38 },
};
const ORDER = [['BODY', 'alu', '本体'], ['BODY', 'pad', '本体'], ['FINGER_N', 'alu', '爪指N'], ['FINGER_N', 'pad', '爪指N'], ['FINGER_P', 'alu', '爪指P'], ['FINGER_P', 'pad', '爪指P']];
const parts = [];
for (const [part, matKey, cn] of ORDER) {
  const list = groups.get(part + '|' + matKey);
  if (!list || !list.length) continue;
  parts.push({ name: 'GRIP_' + part + (matKey === 'pad' ? '_PAD' : ''), cn, matKey, geo: buildMesh(list) });
}

// 自然内距：两爪指相对安装轴的内表面 z
const zRange = (part) => {
  let lo = 1e9, hi = -1e9;
  for (const mk of ['alu', 'pad']) {
    for (const t of (groups.get(part + '|' + mk) || [])) for (const p of t) {
      const q = toLocal(p);
      if (q[2] < lo) lo = q[2];
      if (q[2] > hi) hi = q[2];
    }
  }
  return [lo, hi];
};
const rN = zRange('FINGER_N'), rP = zRange('FINGER_P');
const gapMm = rP[0] - rN[1];
const GAP0 = gapMm / 2 * MM;
console.log('\n爪指 z 范围（本地 mm）: N ' + rN[0].toFixed(2) + ' ~ ' + rN[1].toFixed(2) + '   P ' + rP[0].toFixed(2) + ' ~ ' + rP[1].toFixed(2));
console.log('自然内距 ' + gapMm.toFixed(2) + ' mm   自然半内距 GAP0 = ' + GAP0.toFixed(5) + ' 世界单位');
console.log('（盒子外廓 0.10976 世界单位 → 半宽 0.05488，比自然半内距小 ' + ((GAP0 - 0.05488) * 1000).toFixed(1) + ' 千分单位）');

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
  asset: { version: '2.0', generator: 'grip_from_stl.js' },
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
console.log('\n' + pad('mesh', 22) + pad('部件', 8) + pad('材质', 6) + padS('面数', 9) + padS('顶点', 9) + padS('KB', 7));
let ymin = 1e9, ymax = -1e9;
for (const p of parts) {
  const g = p.geo;
  for (let i = 0; i < g.pos.length; i += 3) { const y = g.pos[i + 1]; if (y < ymin) ymin = y; if (y > ymax) ymax = y; }
  console.log(pad(p.name, 22) + pad(p.cn, 8) + pad(p.matKey, 6) + padS(g.idx.length / 3, 9) + padS(g.pos.length / 3, 9) + padS(((g.pos.byteLength + g.nrm.byteLength + g.idx.byteLength) / 1024).toFixed(0), 7));
}
console.log('件高 ' + (ymax - ymin).toFixed(4) + ' 世界单位（' + H.toFixed(1) + ' mm × ' + MM.toFixed(7) + '）');
console.log('安装面 y = 0 → 最低点 y ' + ymin.toFixed(4) + '（应为 −' + ((ymax - ymin)).toFixed(4) + '）');
console.log('输出', DST, (fs.statSync(DST).size / 1024).toFixed(0), 'KB');
console.log('\n静止（贴台板下表面 2.0745）: 顶 2.0745 → 底 ' + (2.0745 + ymin).toFixed(4) + '，台面 1.6280');
console.log('挂法兰（J6 局部 z = TOOL_MOUNT_Z）: 爪尖伸出 ' + (0.0 - ymin).toFixed(4) + '，盒子顶在 gripPoint 下方 0.005');
