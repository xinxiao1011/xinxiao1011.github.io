// 末端放置台 STL → GLB（第 105 轮：整台按用户给的实体几何重建）
// ---------------------------------------------------------------------------
// 输入：D:/WorkBuddy/芯片/末端放置台.STL（mm，+Y 向上，341,478 面）
//       已复制到 models/plate_src.stl 供脚本读取
// 输出：models/place_table.glb（1 件网格，材质 = 主模型的 新_深灰件）
//
// 一、坐标映射（这个文件最关键的一点）
//   STL 包围盒  0, 0, 445.6414 ~ 362.2619, 200.0008, 625.6415   （mm）
//   台上件 bbox  −0.9413, 1.6502, 0.6526 ~ −0.0770, 2.1274, 1.0821（场景世界）
//   两边的三个轴向跨度逐位对上：
//     x 362.2619 mm × 2.3860165e-3 = 0.86435 = −0.0770 − (−0.9413)   ✓
//     y 200.0008 mm × 2.3860165e-3 = 0.47720 =  2.1274 − 1.6502      ✓
//     z 180.0000 mm × 2.3860165e-3 = 0.42948 =  1.0821 − 0.6526      ✓
//   → 不需要旋转、不需要镜像，就是纯 mm→世界换算 + 平移。轴序与场景一致（Y 向上）。
//
// 二、为什么要在这里就挖三个洞
//   这个 STL 是整台零件的融合导出，它把三件**已经被前几轮换成独立件**的东西也带回来了：
//     · 台板腹下的旧真空吸盘   （第 101 轮已换成 models/cup.glb）
//     · 台板腹下的旧夹爪       （第 102 轮已换成 models/grip.glb）
//     · 台面上的旧固定盘       （第 104 轮用户点名删除，改由 #addCupMountPlate 补新盘）
//   如果原样导入，这三件会和独立件**重叠成双份**，而且旧固定盘会盖住第 104 轮补的新盘。
//   所以按与 js/viewer.js 里 #carveVacuumCup / #carveGripperTool 完全相同的判据，
//   在离线阶段就把它们剔掉：
//     吸盘  以 (−0.4425, 0.871) 为轴、r<0.070、y 1.870~2.0795 的竖直圆柱（质心判据）
//     固定盘 x −0.5095~−0.3755 / y 2.0790~2.1278 / z 0.7955~0.9445（三顶点全在盒内）
//     夹爪  x −0.270~−0.135 / y 1.738~2.076 / z 0.814~1.017（**任一顶点**在盒内，第 106 轮修正）
// 第 106 轮起这三件都**不再用独立件补回去**（吸盘/夹爪整体下架）。剔干净之后吸盘位
// 是一个约 98 × 50 mm 的通孔 —— 第 106 轮曾用一块台面级封板把它盖平，第 107 轮按用户
// 要求**撤掉封板、只把坑底补到 −12 mm**（见下面「把吸盘位这个坑补回来」）。
//
// 三、材质
//   取自主模型 materials 里 name === '新_深灰件' 的原始因子：
//     baseColorFactor [0.11928, 0.13287, 0.15107, 1]（线性）
//     metallicFactor 0.20 / roughnessFactor 0.52 / doubleSided true
//   这样新台面和台面、柜体其它深灰件在同一套光照下完全同色。
//
// 用法：node tools/plate_from_stl.js
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'models/plate_src.stl');
const DST = path.join(ROOT, 'models/place_table.glb');

const S = 2.386016545956327e-3;          // 1 实机 mm → 0.0023860 世界单位
const SZ0 = 445.6414490;                 // STL 的 z 原点（包围盒 min）
const OX = -0.9413, OY = 1.6502, OZ = 0.6526;
const toW = (x, y, z) => [OX + x * S, OY + y * S, OZ + (z - SZ0) * S];

// ============================ 读 STL ============================
const buf = fs.readFileSync(SRC);
const nTri = buf.readUInt32LE(80);
const TRIS = [];
let off = 84;
for (let i = 0; i < nTri; i++) {
  off += 12;                                        // 跳法向（STL 自带法向不可信）
  const t = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (let k = 0; k < 3; k++) {
    const x = buf.readFloatLE(off + k * 12), y = buf.readFloatLE(off + k * 12 + 4), z = buf.readFloatLE(off + k * 12 + 8);
    t[k] = toW(x, y, z);
  }
  off += 36 + 2;
  TRIS.push(t);
}
let mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
for (const t of TRIS) for (const p of t) for (let a = 0; a < 3; a++) {
  if (p[a] < mn[a]) mn[a] = p[a];
  if (p[a] > mx[a]) mx[a] = p[a];
}
console.log('STL', nTri, '面');
console.log('世界包围盒', mn.map(v => v.toFixed(4)).join(', '), '~', mx.map(v => v.toFixed(4)).join(', '));

// ============================ 剔掉三件已被独立件取代的旧几何 ============================
/* 【第 106 轮修正】夹爪的判据盒原来取 x −0.272~−0.140 / y 1.740~2.0745 / z 0.845~0.985，
 * 是按「爪指」的位置定的。但实体夹爪的两块**爪垫**（黑橡胶那两片）在 z 0.8200~0.8438，
 * 落在盒子外面 —— 结果台板腹下留了一条 120×20 mm 的锯齿残边（渲染出来像半只爪子）。
 * 这轮按 models/grip.glb 里五件网格的真实世界包围盒重定：
 *   GRIP_BODY  x −0.2597~−0.1403 / y 1.8631~2.0745 / z 0.8196~1.0104
 *   FINGER±    y 1.8217~1.8765 / z 0.82~0.8438 与 0.989~1.0128（两块爪垫 y 1.7429~1.824）
 * → 盒子放到 x −0.270~−0.135 / y 1.738~2.0760 / z 0.8140~1.0170，并且判据改成
 *   **「三顶点有一个在盒内就剔」**（原来用质心）：盒子里外全是空气与爪子本身，不存在
 *   需要保住的台体材料，用「任一顶点」才能把跨在边界上的三角整片切掉、不留锯齿。
 *   y 上界 2.0760 特意停在台板下表面 2.0797 之下，碰不到台板。 */
const AX = -0.4425, AZ = 0.871, R = 0.070, Y0 = 1.870, Y1 = 2.0795;
const BD = { x0: -0.5095, x1: -0.3755, z0: 0.7955, z1: 0.9445, y0: 2.0790, y1: 2.1278 };
const GR = { x0: -0.2700, x1: -0.1350, y0: 1.7380, y1: 2.0760, z0: 0.8140, z1: 1.0170 };
const inB = (p, B) => p[0] > B.x0 && p[0] < B.x1 && p[1] > B.y0 && p[1] < B.y1 && p[2] > B.z0 && p[2] < B.z1;
let cutCup = 0, cutBoard = 0, cutGrip = 0;
const KEEP = [];
for (const t of TRIS) {
  const c = [(t[0][0] + t[1][0] + t[2][0]) / 3, (t[0][1] + t[1][1] + t[2][1]) / 3, (t[0][2] + t[1][2] + t[2][2]) / 3];
  const r = Math.hypot(c[0] - AX, c[2] - AZ);
  if (r < R && c[1] > Y0 && c[1] < Y1) { cutCup++; continue; }
  if (inB(t[0], BD) && inB(t[1], BD) && inB(t[2], BD)) { cutBoard++; continue; }
  if (inB(t[0], GR) || inB(t[1], GR) || inB(t[2], GR)) { cutGrip++; continue; }
  KEEP.push(t);
}
console.log('剔除：旧吸盘', cutCup, '面 / 旧固定盘', cutBoard, '面 / 旧夹爪', cutGrip, '面  → 保留', KEEP.length, '面');

// ============================ 把吸盘位这个「坑」补回来（第 107 轮）============================
/* 历史：第 106 轮这里补的是一块**台面级封板**（顶面 2.1198 = 台面 2.1202 下 0.17 mm），
 * 把固定盘挖掉之后的通孔整个盖平，俯视看就是一块铁板。用户指出这不对：
 * 「只是删除吸盘，但放置吸盘的这个坑不能封，必须和放夹爪的坑位是同样的」。
 *
 * 实测（tools/qa/_scratch/round107/_open.js / _glbcols.js，竖直射线柱状剖面 + 2.5 mm 网格）：
 *   台面本体顶      197.0 mm  (2.1202)
 *   坑口一级台阶    −2 mm     (195.0)  ← 围着坑口的一圈宽台阶
 *   坑壁二级台阶    −12 mm    (185.0)  ← 坑壁窄台阶，坑底就在这一级
 *   台板下表面      180.0 mm  (2.0797)
 *   夹爪位坑底      −12 mm    (185.0)  ← 夹爪座是盲坑，底也停在 −12，两处同一套标高
 * 也就是说吸盘位本来就有 −2 / −12 两级台阶围出的坑壁，唯独坑**底**被旧固定盘占着。
 * 固定盘撤掉后这里是 x 98 × z 50 mm 的通孔（俯视直接看到 400 mm 以下的柜体），
 * 所以要把坑底补回来 —— 但只补到 −12 mm，绝不封到台面。
 *
 * 坑底板 PIT：顶面 184.7 mm（比 −12 台阶面低 0.3 mm，避免与台阶共面 z-fighting；
 * 这点落差在 12 mm 深的坑里看不出来），底面 180.5 mm（比台板下表面高 0.5 mm，同理），
 * 四周比通孔各大 4 mm 埋进台体材料 —— 俯视看到的仍是「坑」，不是板。
 * z 方向特意放到 0.7920~0.9510：原来 0.8030~0.9370 会在 z 0.944 / 0.795 两处定位销孔
 * 上切出半个月牙，现在这两个孔也被坑底封成盲孔，坑底是连续的一整块。 */
const WY = m => OY + m * S;                       // 实机 mm（相对 STL y=0）→ 世界 y
const PIT = { x0: -0.5680, x1: -0.3140, z0: 0.7920, z1: 0.9510, y0: WY(180.5), y1: WY(184.7) };
const NO_LID = process.env.NO_LID === '1';        // 调试用：1 = 一块板都不补（看原始通孔）
function pushBox(list, B) {
  const v = [
    [B.x0, B.y0, B.z0], [B.x1, B.y0, B.z0], [B.x1, B.y0, B.z1], [B.x0, B.y0, B.z1],
    [B.x0, B.y1, B.z0], [B.x1, B.y1, B.z0], [B.x1, B.y1, B.z1], [B.x0, B.y1, B.z1],
  ];
  const f = [
    [4, 5, 6], [4, 6, 7],   // 顶
    [1, 0, 3], [1, 3, 2],   // 底
    [0, 1, 5], [0, 5, 4],   // −z
    [2, 3, 7], [2, 7, 6],   // +z
    [3, 0, 4], [3, 4, 7],   // −x
    [1, 2, 6], [1, 6, 5],   // +x
  ];
  for (const [a, b, c] of f) list.push([v[a], v[b], v[c]]);
}
if (!NO_LID) pushBox(KEEP, PIT);
console.log(NO_LID ? '补板：试渲，不补任何板'
  : '补板：吸盘位坑底（不封台面）  顶面 ' + ((PIT.y1 - OY) / S).toFixed(1) + ' mm（−12 台阶下 0.3）/ 底面 '
  + ((PIT.y0 - OY) / S).toFixed(1) + ' mm / 尺寸 '
  + ((PIT.x1 - PIT.x0) / S).toFixed(1) + ' × ' + ((PIT.z1 - PIT.z0) / S).toFixed(1) + ' mm');

// ============================ 建网格（按夹角平滑法线）============================
// STL 是纯三角汤，169k 个独立顶点；先按位置焊接，再按 cos40° 分组累积法线：
// 同一位置、法线夹角 < 40° 的归一组 → 圆柱面/圆角连续，直角棱线仍是硬边。
const Q = 1e4;                 // 焊接精度 0.1 µm（STL 坐标本身就是 float32，足够）
const DOT_MIN = 0.77;          // cos40°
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
        hit = { out: pos.length / 3, nx, ny, nz };
        pos.push(p[0], p[1], p[2]);
        nrm.push(nx, ny, nz);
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
const geo = buildMesh(KEEP);
console.log('焊接后顶点', geo.pos.length / 3, ' 三角形', geo.idx.length / 3);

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
const pos = geo.pos, nrm = geo.nrm, idx = geo.idx;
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
// 节点名沿用 GLB 里的 工作台_工装01：标注锚点、部件树、流程代码都按这个名字找它
const nodes = [{ mesh: 0, name: '工作台_工装01', extras: { cn: '末端放置台' } }];

const tail = Buffer.alloc((4 - (len % 4)) % 4);
if (tail.length) { chunks.push(tail); len += tail.length; }
const binBuf = Buffer.concat(chunks);
const gltf = {
  asset: { version: '2.0', generator: 'plate_from_stl.js' },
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

// ============================ 报告 ============================
console.log('\n输出', DST, (fs.statSync(DST).size / 1048576).toFixed(2), 'MB');
console.log('GLB 顶点', pos.length / 3, ' / 三角形', idx.length / 3, ' / 索引', small ? 'Uint16' : 'Uint32');
console.log('GLB 包围盒', vmin.map(v => v.toFixed(4)).join(', '), '~', vmax.map(v => v.toFixed(4)).join(', '));
console.log('与台上原件的包围盒差异 mm：');
for (let k = 0; k < 3; k++) {
  console.log('  ' + 'xyz'[k] + '  下 ' + ((vmin[k] - mn[k]) / S).toFixed(3) + '  上 ' + ((vmax[k] - mx[k]) / S).toFixed(3));
}
