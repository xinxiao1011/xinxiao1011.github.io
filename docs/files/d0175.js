// STL → 按关节拆件的 GLB（ABB 机械臂外形替换用）
// ---------------------------------------------------------------------------
// 输入：models/abb_src.stl（用户提供的 ABB 机器人 STL，mm，+Y 向上、+Z 为机器人正前方）
// 输出：models/abb_arm.glb（每个零件一份 mesh，坐标已换算到对应 RIG_Jn 的局部系，单位 m）
//
// 为什么要「按连通域拆 + 换算到骨架局部系」：
//   STL 是一块死面，整件只能当刚体用；而数字孪生里机械臂要按 6 轴动起来。
//   拆成「底座 / 回转座 / 大臂 / 小臂 / 腕部 / 法兰」后，各自挂到 RIG_J1…RIG_J6，
//   姿态仍由 flowaction 的关节角驱动，和原来程序化那台一致。
//
// 关节中心（tools/stl_rig_probe.js 实测，RANSAC 圆拟合）：
//   J1 轴（竖直）  STL (x 137.1, z 185.5)            ← 底座裙边圆 Ø246.8
//   J2 轴（水平）  STL (y 1285.3, z 192.65)          ← 回转座两侧圆端盖 Ø137.7（左右独立拟合差 0.05 mm）
//   J3 轴（水平）  STL (y 1732.2, z 192.7)           ← 大臂肘头圆 Ø141.8
//   腕心（J5）     STL (137.1, 1774.2, 643.5)        ← J3 沿小臂 +450.8
//   法兰面         STL z 720.65                      ← 整件最外端，距腕心 77.2 ≈ 骨架 82.6
//
// 与数字孪生骨架的换算（Viewer 归一化后的世界坐标，零位实测）：
//   J1 (−0.4239, 1.6502, −0.3596)、J2 (−0.4230, 2.6101, −0.3529)、
//   J3 (−0.4230, 3.6788, −0.3532)、J6 (−0.4230, 3.7800, 0.9198)
//   逐段比值 959.9/400.3、1068.7/446.9、1079.9/450.8、197.8/82.6 → 一致落在 2.3955。
//   （这台孪生体的机器人本身就是实机的 2.3955 倍，所以 STL 必须同倍放大才对得上关节。）
//   平移由「底座安装面 = J1 原点」「法兰面 = J6 原点」两处锚定，J2/J3 落到 ±1 mm。
//
// 用法：node tools/arm_from_stl.js
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'models/abb_src.stl');
const DST = path.join(ROOT, 'models/abb_arm.glb');

const S = 2.3955;                                   // 放大倍数（STL mm × S / 1000 → 归一化世界单位）
// Viewer 会把整站缩放到 5.6 单位高（#mount 里的 normalizeScale），骨架节点因此也带着这个缩放。
// 几何烘进骨架局部系时必须先除掉它，否则挂上去会被再放大一遍（2.386 倍，整条臂变成两根塔）。
const K = 2.386016545956327;                        // = Viewer.normalizeScale（bench_anim_draco.glb 实测）
const T = [-0.75230, -0.46979, -0.80652];           // 平移（m）
const RIG = {
  BASE: [-0.4239, 1.6502, -0.3596],
  J1: [-0.4239, 1.6502, -0.3596],
  J2: [-0.4230, 2.6101, -0.3529],
  J3: [-0.4230, 3.6788, -0.3532],
  J6: [-0.4230, 3.7800, 0.9198],
};
const Z_PIVOT = 643.5;      // 腕心 STL z：法兰件在此切断，后段留在小臂上（否则 j5 一转就戳穿腕壳）

// 连通域 → 零件（按面数降序编号，与 tools/stl_info.js 一致）
//   #0 大臂铸件（含肘头）  #1 回转座（含 J2 轴承座/两侧圆盖）  #2 腕部壳体
//   #3 底座（筒身+方底板+航插）  #4 法兰  #5 小臂铸件  #6 腕环  #7/#8 杂屑（贴在大臂上）
const LINK = ['J2', 'J1', 'J3', 'BASE', 'J6', 'J3', 'J3', 'J2', 'J2'];
// 腕壳（#2）单独成件：既保留「腕部」标注锚点，也便于将来单独上材质
const SHELL_NAME = { 2: ['IRB_J4_WRIST', '腕部'] };
const MESH_NAME = { BASE: 'IRB_BASE', J1: 'IRB_J1', J2: 'IRB_J2_ARM', J3: 'IRB_J3_FORE', J6: 'IRB_J6_FLANGE' };
const CN = { BASE: '底座', J1: '回转座', J2: '大臂', J3: '小臂', J6: '法兰盘' };
const BAND = { shell: 0, y0: 1585, y1: 1638 };      // 大臂红色标识带（实机那一圈红，STL 不带颜色）

// ============================ 读 STL ============================
const buf = fs.readFileSync(SRC);
const nTri = buf.readUInt32LE(80);
const TRIS = [];                                    // 每个三角面 3 个点，STL mm
{
  let off = 84;
  for (let i = 0; i < nTri; i++) {
    off += 12;
    TRIS.push([
      [buf.readFloatLE(off), buf.readFloatLE(off + 4), buf.readFloatLE(off + 8)],
      [buf.readFloatLE(off + 12), buf.readFloatLE(off + 16), buf.readFloatLE(off + 20)],
      [buf.readFloatLE(off + 24), buf.readFloatLE(off + 28), buf.readFloatLE(off + 32)],
    ]);
    off += 38;
  }
}

// ============================ 焊接 + 连通域 ============================
const Q = 1e4;
const vmap = new Map();
const vid = (p) => {
  const key = Math.round(p[0] * Q) + ',' + Math.round(p[1] * Q) + ',' + Math.round(p[2] * Q);
  let id = vmap.get(key);
  if (id === undefined) { id = vmap.size; vmap.set(key, id); }
  return id;
};
const TRI_ID = TRIS.map(t => t.map(vid));
const nv = vmap.size;
const par = new Int32Array(nv);
for (let i = 0; i < nv; i++) par[i] = i;
const find = x => { while (par[x] !== x) { par[x] = par[par[x]]; x = par[x]; } return x; };
const uni = (a, b) => { a = find(a); b = find(b); if (a !== b) par[a] = b; };
for (const t of TRI_ID) { uni(t[0], t[1]); uni(t[1], t[2]); }
const cntMap = new Map();
for (const t of TRI_ID) cntMap.set(find(t[0]), (cntMap.get(find(t[0])) || 0) + 1);
const rank = new Map([...cntMap.entries()].sort((a, b) => b[1] - a[1]).map(([r], i) => [r, i]));
const shells = Array.from({ length: rank.size }, () => []);
for (let i = 0; i < nTri; i++) shells[rank.get(find(TRI_ID[i][0]))].push(i);

// ============================ 平面裁剪 ============================
// 把三角形集合按 y = value 切开，返回 [< value, >= value] 两组；两组的三角形都完整闭合，不留洞。
// 不用「按重心选面」的做法：大臂侧板上存在跨度 200 mm 的长条三角形，那样切出来是锯齿。
function clipY(triList, value, axis = 1) {
  const lo = [], hi = [];
  const S_ = (p) => (p[axis] < value ? -1 : p[axis] > value ? 1 : 0);
  const interp = (a, b) => {
    const f = (value - a[axis]) / (b[axis] - a[axis]);
    const q = [a[0], a[1], a[2]];
    q[axis] = value;
    for (let k = 0; k < 3; k++) if (k !== axis) q[k] = a[k] + (b[k] - a[k]) * f;
    return q;
  };
  // 单侧裁剪（Sutherland–Hodgman）：平面上/平面内的顶点两侧都保留，
  // 这样两块的边界完全重合，不会出现只有一侧补到三角形的破洞。
  const keep = (poly, neg) => {
    const out = [];
    for (let i = 0; i < poly.length; i++) {
      const A = poly[i], B = poly[(i + 1) % poly.length];
      const inA = neg ? A.s <= 0 : A.s >= 0;
      const inB = neg ? B.s <= 0 : B.s >= 0;
      if (inA) out.push(A);
      if (inA !== inB) out.push({ p: interp(A.p, B.p), s: 0 });
    }
    return out;
  };
  for (const item of triList) {
    const t = coordsOf(item);
    const s = t.map(S_);
    if (s[0] <= 0 && s[1] <= 0 && s[2] <= 0) { lo.push(item); continue; }
    if (s[0] >= 0 && s[1] >= 0 && s[2] >= 0) { hi.push(item); continue; }
    const poly = t.map((p, k) => ({ p, s: s[k] }));
    for (const [neg, dst] of [[true, lo], [false, hi]]) {
      const q = keep(poly, neg);
      // 裁剪后是三角形或四边形（凸），扇形三角化即可；面积为零的（三点共线）丢掉
      for (let k = 1; k + 1 < q.length; k++) {
        const A = q[0].p, B = q[k].p, C = q[k + 1].p;
        const ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2];
        const vx = C[0] - A[0], vy = C[1] - A[1], vz = C[2] - A[2];
        const cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx;
        if (cx * cx + cy * cy + cz * cz < 1e-12) continue;
        dst.push({ coords: [A, B, C] });
      }
    }
  }
  return [lo, hi];
}
const coordsOf = (item) => ((item && item.coords) ? item.coords : TRIS[item]);

// ============================ 建网格（按夹角平滑法线）============================
const DOT_MIN = 0.77;                               // cos40°：超过算同一光滑组，否则是硬边
function buildMesh(triList, xf) {
  const pos = [], nrm = [], idx = [];
  const acc = new Map();
  for (const item of triList) {
    const t = coordsOf(item);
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
      } else {
        hit.nx += nx; hit.ny += ny; hit.nz += nz;
      }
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

const toWorld = (x, y, z) => [x * S / 1000 + T[0], y * S / 1000 + T[1], z * S / 1000 + T[2]];
const xfFor = (link) => {
  const o = RIG[link];
  return (x, y, z) => {
    const w = toWorld(x, y, z);
    return [(w[0] - o[0]) / K, (w[1] - o[1]) / K, (w[2] - o[2]) / K];
  };
};

// ============================ 分件 ============================
const parts = [];
const add = (name, cn, link, tris) => {
  if (!tris.length) return;
  parts.push({ name, cn, link, geo: buildMesh(tris, xfFor(link)) });
};
for (let s = 0; s < shells.length; s++) {
  const list = shells[s];
  if (!list.length) continue;
  const link = LINK[s] || 'J3';

  if (s === BAND.shell) {
    // 大臂：在标识带上下沿精确裁剪，红带单独成件
    const [below, above] = clipY(list, BAND.y0);
    const [band, top] = clipY(above, BAND.y1);
    add('IRB_J2_ARM', '大臂', link, below.concat(top));
    add('IRB_J2_ARM_red', '大臂·红色标识带', link, band);
    continue;
  }
  if (link === 'J6') {
    // 法兰件在腕心平面切断：前段跟 J6 转，后段留在小臂里
    const [back, front] = clipY(list, Z_PIVOT, 2);
    add('IRB_J3_WRISTBACK', '小臂·腕部后段', 'J3', back);
    add(MESH_NAME.J6, CN.J6, 'J6', front);
    continue;
  }
  const alias = SHELL_NAME[s];
  if (alias) add(alias[0], alias[1], link, list);
  else add(MESH_NAME[link], CN[link], link, list);
}

// 同名件合并（一个关节可能拆出好几块连通域）
const merged = new Map();
for (const p of parts) {
  let g = merged.get(p.name);
  if (!g) { g = { name: p.name, cn: p.cn, link: p.link, pos: [], nrm: [], idx: [] }; merged.set(p.name, g); }
  const base = g.pos.length / 3;
  for (const v of p.geo.pos) g.pos.push(v);
  for (const v of p.geo.nrm) g.nrm.push(v);
  for (const v of p.geo.idx) g.idx.push(v + base);
}
const out = [...merged.values()].map(g => ({
  name: g.name, cn: g.cn, link: g.link,
  geo: { pos: new Float32Array(g.pos), nrm: new Float32Array(g.nrm), idx: new Uint32Array(g.idx) },
}));
const ORDER = ['IRB_BASE', 'IRB_J1', 'IRB_J2_ARM', 'IRB_J2_ARM_red', 'IRB_J3_FORE', 'IRB_J4_WRIST', 'IRB_J3_WRISTBACK', 'IRB_J6_FLANGE'];
out.sort((a, b) => ORDER.indexOf(a.name) - ORDER.indexOf(b.name));

// ============================ GLB 写出 ============================
const chunks = [], views = [], accessors = [], meshes = [], nodes = [];
let len = 0;
function addView(b, target) {
  const pad = (4 - (len % 4)) % 4;
  if (pad) { chunks.push(Buffer.alloc(pad)); len += pad; }
  const off = len;
  chunks.push(b); len += b.length;
  views.push({ buffer: 0, byteOffset: off, byteLength: b.length, target });
  return views.length - 1;
}
for (const p of out) {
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
  meshes.push({ name: p.name, primitives: [{ attributes: { POSITION: aPos, NORMAL: aNrm }, indices: aIdx, material: 0, mode: 4 }] });
  nodes.push({ mesh: meshes.length - 1, name: p.name, extras: { cn: p.cn, link: p.link } });
}
const tail = Buffer.alloc((4 - (len % 4)) % 4);
if (tail.length) { chunks.push(tail); len += tail.length; }
const binBuf = Buffer.concat(chunks);
const gltf = {
  asset: { version: '2.0', generator: 'arm_from_stl.js' },
  scene: 0, scenes: [{ nodes: nodes.map((_, i) => i) }],
  nodes, meshes,
  materials: [{ name: 'arm', pbrMetallicRoughness: { baseColorFactor: [0.88, 0.89, 0.9, 1], metallicFactor: 0.1, roughnessFactor: 0.5 }, doubleSided: true }],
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
const f = (v) => (v < 0 ? '' : ' ') + v.toFixed(3);
console.log('STL 三角面', nTri, '→ 焊接顶点', nv, '→ 输出', out.length, '件');
console.log(pad('mesh', 20) + pad('link', 6) + padS('面数', 9) + padS('顶点', 9) + padS('KB', 7));
for (const p of out) {
  const kb = (p.geo.pos.byteLength + p.geo.nrm.byteLength + p.geo.idx.byteLength) / 1024;
  console.log(pad(p.name, 20) + pad(p.link, 6) + padS(p.geo.idx.length / 3, 9) + padS(p.geo.pos.length / 3, 9) + padS(kb.toFixed(0), 7));
}
console.log('输出', DST, (fs.statSync(DST).size / 1048576).toFixed(2), 'MB');
console.log('\n关节对位（世界坐标 m）：');
for (const p of out) {
  const o = RIG[p.link];
  const g = p.geo;
  const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < g.pos.length; i += 3) for (let k = 0; k < 3; k++) {
    const v = g.pos[i + k] * K + o[k];
    if (v < mn[k]) mn[k] = v; if (v > mx[k]) mx[k] = v;
  }
  console.log('  ' + pad(p.name, 20) + 'y ' + padS(f(mn[1]), 8) + '~' + padS(f(mx[1]), 8) + '   z ' + padS(f(mn[2]), 8) + '~' + padS(f(mx[2]), 8));
}
console.log('  骨架：J1 y=' + RIG.J1[1] + '  J2 y=' + RIG.J2[1] + '  J3 y=' + RIG.J3[1] + '  J6 z=' + RIG.J6[2]);
