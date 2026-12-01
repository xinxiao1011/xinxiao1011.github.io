/**
 * ABB IRB 1200-5/0.9 机械臂外形重建（第 96 轮，按实机三视图 1:1 重做）
 * ---------------------------------------------------------------------------
 * 机型依据：实体铭牌 IRB 1200-5/0.9 —— 臂展 0.9 m、负载 5 kg、本体 54 kg、IP40
 * （ABB 产品规格 3HAC046982 与铭牌照片一致）。三张实体图分别是前、左、右三面。
 *
 * 与第 37 轮那版的区别（那版被用户判为「模样不对」）：
 *   · 底座：方底板 → 圆筒 → 回转裙边，三层分明；筒身有一道真实的分型槽，
 *     侧面是航插面板，正面贴铭牌，四角地脚螺栓沉在沉孔里。
 *   · 回转座（J1）：不再是「花瓶」。真机是一个带竖直分型面的铸件：下口接裙边，
 *     往上在 Z 向鼓起成髋、X 向收窄，顶部一圈轴承座托住 J2 轴筒。
 *   · J2 轴头：真机最抢眼的特征 —— 两侧各一块 Ø0.285 圆形端盖，盖上一圈 12 颗
 *     内六角螺栓 + 中央凸台（照片里那个「轮子」就是它）。第 37 轮做成了椭圆腰形板。
 *   · 大臂：方箱梁（圆角矩形截面，X 厚 0.15 / Z 宽 0.20），从轴头翻出来，到肘部
 *     收窄再鼓起成肘头；外侧贴红色标识带（照片里那两道红条）。
 *   · 小臂：真机是**叉形**（clevis）——两块侧板抱住大臂肘头，中间一段过渡铸件，
 *     再往前收成细长梁；梁中心线在腕部抬升 42.4 mm（骨架给定的偏置）。
 *   · 腕部：J4 回转筒 + J5 双颊叉 + 法兰盘，工具偏置 82.9 mm，全部压在骨架点上。
 *   · 线缆包：黑色波纹管沿腰侧 → 大臂外侧 → 小臂外侧走一圈，带固定卡箍。
 *
 * 坐标约定（局部，单位 m，与 GLB 骨骼同尺度）：
 *   RIG_J1：原点在安装面，+Y 向上，+X = J2 轴向，+Z 为机器人正前方
 *   RIG_J2：原点在 J2 轴心，+Y 指向肘部，臂板厚沿 X
 *   RIG_J3：原点在 J3 轴心，+Z 指向腕部，+Y 为小臂平面内的「上」
 *   RIG_J4：原点在腕心（= J5 轴心），-Z 回指肘部，+Z 是法兰朝向
 */

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const L1 = 0.4023;      // J1 安装面 → J2 轴心
const L2 = 0.4479;      // J2 → J3
const L3 = 0.4506;      // J3 → 腕心
const L4 = 0.0829;      // 腕心 → 法兰

/* ================================ 几何工具 ================================ */

// 回转体：pts = [[r, y], ...]，从下往上
function lathe(pts, seg = 64) {
  const v = pts.map(([r, y]) => new THREE.Vector2(Math.max(r, 0.0001), y));
  const g = new THREE.LatheGeometry(v, seg);
  g.computeVertexNormals();
  return g;
}

function cyl(r, h, seg = 48) { return new THREE.CylinderGeometry(r, r, h, seg); }
function cylX(r, h, seg = 48) { const g = cyl(r, h, seg); g.rotateZ(Math.PI / 2); return g; }
function cylZ(r, h, seg = 48) { const g = cyl(r, h, seg); g.rotateX(Math.PI / 2); return g; }

// 圆角矩形 Shape（居中）
function rrect(w, h, r) {
  const s = new THREE.Shape();
  const x = w / 2, y = h / 2;
  r = Math.min(r, x, y);
  s.moveTo(-x + r, -y);
  s.lineTo(x - r, -y); s.quadraticCurveTo(x, -y, x, -y + r);
  s.lineTo(x, y - r); s.quadraticCurveTo(x, y, x - r, y);
  s.lineTo(-x + r, y); s.quadraticCurveTo(-x, y, -x, y - r);
  s.lineTo(-x, -y + r); s.quadraticCurveTo(-x, -y, -x + r, -y);
  return s;
}

// 由 2D 轮廓沿 Z 挤出，带倒角；结果以厚度中心为原点
function extrudeZ(shape, depth, bevel = 0.005, curveSegments = 20) {
  const b = Math.min(bevel, depth * 0.35);
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: depth - b * 2, bevelEnabled: b > 0, bevelSize: b, bevelThickness: b,
    bevelSegments: 2, curveSegments,
  });
  g.translate(0, 0, b - depth / 2);
  g.computeVertexNormals();
  return g;
}

// 轮廓定义在 (z, y) 平面，沿 X 挤成侧板：shape.x → 世界 z
function plateX(shapeZY, thick, bevel = 0.004) {
  const g = extrudeZ(shapeZY, thick, bevel);
  g.rotateY(-Math.PI / 2);
  return g;
}

/**
 * 放样体：一串超椭圆截面环 → 光滑铸件外形。
 * ring = { a, r1, r2, c1=0, c2=0, n=2 }   a = 轴向坐标；n: 2 椭圆 / 4 近方
 * axis = 'y' | 'z'；截面在垂直于轴的平面内（r1 沿第一横轴，r2 沿第二横轴）
 */
function loft(rings, axis = 'y', seg = 56, capA = true, capB = true) {
  const rs = rings.map(r => {
    const n = r.n || 2, e = 2 / n, pts = [];
    for (let i = 0; i < seg; i++) {
      const t = i / seg * Math.PI * 2;
      const c = Math.cos(t), s = Math.sin(t);
      const u = (r.c1 || 0) + r.r1 * Math.sign(c) * Math.abs(c) ** e;
      const v = (r.c2 || 0) + r.r2 * Math.sign(s) * Math.abs(s) ** e;
      pts.push(axis === 'y' ? [u, r.a, v] : [u, v, r.a]);
    }
    return pts;
  });
  const pos = [], idx = [];
  for (const ring of rs) for (const p of ring) pos.push(p[0], p[1], p[2]);
  const rev = axis === 'z';
  for (let k = 0; k < rs.length - 1; k++) {
    const a0 = k * seg, b0 = (k + 1) * seg;
    for (let i = 0; i < seg; i++) {
      const j = (i + 1) % seg;
      if (!rev) { idx.push(a0 + i, b0 + i, b0 + j, a0 + i, b0 + j, a0 + j); }
      else { idx.push(a0 + i, b0 + j, b0 + i, a0 + i, a0 + j, b0 + j); }
    }
  }
  const cap = (ri, end) => {
    const r = rings[ri], base = pos.length / 3;
    pos.push(r.c1 || 0, axis === 'y' ? r.a : (r.c2 || 0), axis === 'y' ? (r.c2 || 0) : r.a);
    const a0 = ri * seg;
    for (let i = 0; i < seg; i++) {
      const j = (i + 1) % seg;
      if ((end && !rev) || (!end && rev)) idx.push(base, a0 + j, a0 + i);
      else idx.push(base, a0 + i, a0 + j);
    }
  };
  if (capA) cap(0, false);
  if (capB) cap(rs.length - 1, true);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// 变换：把几何搬到局部位置
function at(g, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  if (rx) g.rotateX(rx);
  if (ry) g.rotateY(ry);
  if (rz) g.rotateZ(rz);
  g.translate(x, y, z);
  return g;
}

/**
 * 波纹管：沿点列扫一根带肋的黑色蛇皮管（真机走线）
 * 半径按 sin 波动 → 一圈圈肋，光照下能看出波纹
 */
function rippleTube(points, r = 0.0095, ribs = 34, tubular = 220, radial = 8) {
  const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)), false, 'catmullrom', 0.4);
  const frames = curve.computeFrenetFrames(tubular, false);
  const pos = [], idx = [];
  for (let i = 0; i <= tubular; i++) {
    const t = i / tubular;
    const p = curve.getPointAt(t);
    const N = frames.normals[i], B = frames.binormals[i];
    const rr = r * (1 + 0.07 * Math.sin(t * Math.PI * 2 * ribs));
    for (let j = 0; j <= radial; j++) {
      const a = j / radial * Math.PI * 2;
      const cx = Math.cos(a) * rr, cy = Math.sin(a) * rr;
      pos.push(p.x + N.x * cx + B.x * cy, p.y + N.y * cx + B.y * cy, p.z + N.z * cx + B.z * cy);
    }
  }
  for (let i = 0; i < tubular; i++) {
    for (let j = 0; j < radial; j++) {
      const a0 = i * (radial + 1) + j, b0 = (i + 1) * (radial + 1) + j;
      idx.push(a0, b0, b0 + 1, a0, b0 + 1, a0 + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// 沿弧面贴合的圆柱壳（航插面板用）
function shell(r, h, y, start, len, seg = 24) {
  const g = new THREE.CylinderGeometry(r, r, h, seg, 1, true, start, len);
  g.translate(0, y, 0);
  return g;
}

/* ================================ 零件收集器 ================================ */

class Kit {
  constructor() { this.bags = { white: [], grey: [], dark: [], red: [], hose: [] }; }
  add(g, kind = 'white') { (this.bags[kind] || this.bags.white).push(g); return this; }
  // 一圈螺栓：axis 'x' | 'y' | 'z'
  bolts(cx, cy, cz, ringR, n, r = 0.0055, axis = 'x', kind = 'grey', phase = 0, h = 0.006) {
    for (let i = 0; i < n; i++) {
      const a = phase + i / n * Math.PI * 2;
      const px = Math.cos(a) * ringR, py = Math.sin(a) * ringR;
      let g;
      if (axis === 'x') { g = cylX(r, h, 12); g.translate(cx, cy + py, cz + px); }
      else if (axis === 'y') { g = cyl(r, h, 12); g.translate(cx + px, cy, cz + py); }
      else { g = cylZ(r, h, 12); g.translate(cx + px, cy + py, cz); }
      this.add(g, kind);
    }
    return this;
  }
  merged() {
    const out = {};
    for (const k of Object.keys(this.bags)) {
      const list = this.bags[k];
      if (!list.length) continue;
      const clean = list.map(x => {
        let c = x.clone();
        for (const n of Object.keys(c.attributes)) if (n !== 'position' && n !== 'normal') c.deleteAttribute(n);
        if (c.index) c = c.toNonIndexed();
        if (!c.attributes.normal) c.computeVertexNormals();
        return c;
      });
      const g = clean.length === 1 ? clean[0] : mergeGeometries(clean, false);
      if (!g) { console.warn('[IRB] merge failed:', k, clean.length); continue; }
      g.computeVertexNormals();
      out[k] = g;
    }
    return out;
  }
}

/* ================================ 底座（固定件） ================================ */
/**
 * 实拍（右视图）：方底板（四角地脚螺栓沉在沉孔里）→ 圆筒 → 筒身中部一道分型槽
 * → 顶部一圈外扩唇口（回转座的裙边压在它上面）。筒身侧面是航插面板，正面贴铭牌。
 */
function buildBase() {
  const K = new Kit();

  // 底板：圆角方板 + 二级凸台 + 四角地脚螺栓（沉孔）
  K.add(at(extrudeZ(rrect(0.292, 0.292, 0.030), 0.024, 0.005), 0, 0.012, 0, -Math.PI / 2, 0, 0));
  K.add(at(extrudeZ(rrect(0.252, 0.252, 0.026), 0.011, 0.004), 0, 0.0295, 0, -Math.PI / 2, 0, 0));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    K.add(at(cyl(0.0215, 0.006, 24), sx * 0.108, 0.0325, sz * 0.108), 'grey');   // 垫圈
    K.add(at(cyl(0.0165, 0.012, 20), sx * 0.108, 0.038, sz * 0.108), 'dark');    // 螺栓头
    K.add(at(cyl(0.0060, 0.014, 12), sx * 0.108, 0.043, sz * 0.108), 'dark');    // 内六角孔
  }

  // 筒身：直筒 + 中部一道分型槽 + 顶部唇口
  K.add(lathe([
    [0.1140, 0.032], [0.1210, 0.040], [0.1210, 0.100],
    [0.1175, 0.104], [0.1175, 0.110], [0.1210, 0.114],
    [0.1210, 0.170], [0.1245, 0.176], [0.1245, 0.184],
    [0.1180, 0.189], [0.0700, 0.191], [0.0000, 0.191],
  ], 72));
  // 分型槽（深色细环，几何下沉 0.6 mm）
  K.add(lathe([[0.1173, 0.1035], [0.1188, 0.105], [0.1188, 0.109], [0.1173, 0.1105]], 72), 'dark');

  // 航插面板（背面 -Z）：贴合筒身的圆角平板 + 三个航插
  K.add(at(extrudeZ(rrect(0.098, 0.058, 0.012), 0.014, 0.003), 0, 0.120, -0.1215), 'white');
  for (let i = 0; i < 3; i++) {
    K.add(at(cylZ(0.0105, 0.014, 18), -0.030 + i * 0.030, 0.120, -0.130), 'dark');
  }

  // 顶部唇口的一道细缝（J1 与底座的真实分型线）
  K.add(lathe([[0.1248, 0.1835], [0.1262, 0.185], [0.1262, 0.1875], [0.1248, 0.189]], 72), 'dark');
  return K.merged();
}

/* ================================ 回转座 J1 ================================ */
/**
 * 实拍（右视图）：裙边压在底座唇口上，往上先微微收腰，再在前后（Z）方向鼓起成
 * 髋部、左右（X）方向明显收窄 —— 侧面看是胖梯形、正面看是窄塔。顶部一圈轴承座
 * （圆柱）托住 J2 轴筒。
 */
function buildJ1() {
  const K = new Kit();

  // 裙边 + 髋部 + 上收：一路放样，截面用超椭圆（近方形带大圆角）
  K.add(loft([
    { a: 0.184, r1: 0.1235, r2: 0.1245, n: 2.2 },
    { a: 0.196, r1: 0.1255, r2: 0.1270, n: 2.4 },
    { a: 0.212, r1: 0.1215, r2: 0.1270, n: 2.6 },
    { a: 0.238, r1: 0.1150, r2: 0.1315, n: 2.9 },
    { a: 0.268, r1: 0.1085, r2: 0.1345, n: 3.1 },
    { a: 0.300, r1: 0.1040, r2: 0.1330, n: 3.3 },
    { a: 0.330, r1: 0.0980, r2: 0.1270, n: 3.5 },
    { a: 0.358, r1: 0.0880, r2: 0.1175, n: 3.6 },
    { a: 0.380, r1: 0.0790, r2: 0.1075, n: 3.7 },
    { a: 0.396, r1: 0.0740, r2: 0.1005, n: 3.8 },
  ], 'y', 60), 'white');

  // 裙边口沿的密封缝
  K.add(lathe([[0.1257, 0.1955], [0.1277, 0.1975], [0.1277, 0.2005], [0.1257, 0.2025]], 64), 'dark');

  // 顶部轴承座（J2 轴筒外壳，随 J1 不转，托住轴头）
  K.add(at(cylX(0.1030, 0.150, 56), 0, L1, 0), 'white');
  // 轴承座两侧的环形台阶（照片里轴头端盖外圈能看到这一圈）
  for (const sx of [-1, 1]) {
    K.add(at(cylX(0.1030, 0.008, 56), sx * 0.0778, L1, 0), 'grey');
  }

  // 腰身正面的竖直分型线（浅凹槽）
  K.add(at(new THREE.BoxGeometry(0.0022, 0.120, 0.004), 0, 0.265, 0.1338), 'grey');

  // 走线：从底座航插面板上来到肩后
  K.add(rippleTube([
    [0.050, 0.108, -0.114], [0.062, 0.160, -0.114], [0.074, 0.216, -0.112], [0.082, 0.268, -0.104],
    [0.084, 0.326, -0.096], [0.070, 0.376, -0.104], [0.052, 0.392, -0.112],
  ], 0.0095, 16, 110, 8), 'hose');
  // 走线卡箍（贴在腰身上）
  for (const [yy, xx, zz] of [[0.226, 0.076, -0.112], [0.312, 0.084, -0.099]]) {
    K.add(at(new THREE.BoxGeometry(0.024, 0.011, 0.020), xx, yy, zz), 'dark');
  }
  return K.merged();
}

/* ================================ 大臂 J2 ================================ */
/**
 * 实拍（右视图 / 前视图）：J2 轴头两侧各一块 Ø0.285 圆形端盖，一圈 12 颗内六角
 * 螺栓 + 中央凸台（照片里那个像轮子的东西就是它）。大臂是方箱梁，从轴头翻出来，
 * 到肘部收窄再鼓成肘头，外侧贴红色标识带。
 */
function buildUpperArm() {
  const K = new Kit();

  // 轴筒本体
  K.add(at(cylX(0.1335, 0.150, 60), 0, 0, 0), 'white');
  // 两侧圆形端盖（Ø0.285）
  for (const sx of [-1, 1]) {
    K.add(at(cylX(0.1425, 0.013, 64), sx * 0.0745, 0, 0), 'white');       // 盖板
    // 盖板外沿的细缝：只能做「环」，做整圆盘会把盖面连同螺栓一起盖住
    {
      const rim = new THREE.RingGeometry(0.1355, 0.1426, 64, 1);
      rim.rotateY(Math.PI / 2);
      rim.translate(sx * 0.0812, 0, 0);
      K.add(rim, 'grey');
    }
    K.add(at(cylX(0.0530, 0.011, 44), sx * 0.0855, 0, 0), 'white');       // 中央凸台
    K.bolts(sx * 0.0822, 0, 0, 0.1120, 12, 0.0072, 'x', 'grey', Math.PI / 12, 0.006);
    K.bolts(sx * 0.0925, 0, 0, 0.0330, 6, 0.0050, 'x', 'dark', 0, 0.004);
  }

  // 方箱梁：圆角矩形截面，从轴头里翻出来
  K.add(loft([
    { a: 0.072, r1: 0.0760, r2: 0.0885, n: 2.7 },
    { a: 0.130, r1: 0.0765, r2: 0.0888, n: 2.7 },
    { a: 0.200, r1: 0.0758, r2: 0.0870, n: 2.7 },
    { a: 0.270, r1: 0.0738, r2: 0.0842, n: 2.7 },
    { a: 0.330, r1: 0.0718, r2: 0.0818, n: 2.7 },
    { a: 0.372, r1: 0.0705, r2: 0.0832, n: 2.6 },
  ], 'y', 56), 'white');

  // 肘头：先鼓宽再收，末端接 J3 轴筒
  K.add(loft([
    { a: 0.372, r1: 0.0705, r2: 0.0832, n: 2.6 },
    { a: 0.400, r1: 0.0712, r2: 0.0858, n: 2.5 },
    { a: 0.424, r1: 0.0712, r2: 0.0864, n: 2.4 },
    { a: 0.440, r1: 0.0700, r2: 0.0852, n: 2.3 },
    { a: 0.4479, r1: 0.0655, r2: 0.0800, n: 2.2 },
  ], 'y', 56), 'white');
  K.add(at(cylX(0.0865, 0.1350, 56), 0, L2, 0), 'white');
  // 肘部两侧的加工面（小圆环）
  for (const sx of [-1, 1]) {
    K.add(at(cylX(0.0865, 0.004, 56), sx * 0.0672, L2, 0), 'grey');
  }

  // 红色标识带（照片里大臂外侧那道红条）
  K.add(loft([
    { a: 0.306, r1: 0.0731, r2: 0.0846, n: 2.7 },
    { a: 0.352, r1: 0.0723, r2: 0.0832, n: 2.7 },
  ], 'y', 56, false, false), 'red');

  // 两侧沿边的一排沉头螺钉
  for (const sx of [-1, 1]) {
    for (let i = 0; i < 6; i++) {
      const y = 0.115 + i * 0.042;
      K.add(at(cylX(0.0056, 0.005, 12), sx * 0.0742, y, -0.052 + (i % 2) * 0.006), 'grey');
    }
  }

  // 走线：贴大臂外侧（+X）从肩后一直到肘后
  K.add(rippleTube([
    [0.050, -0.010, -0.112], [0.070, 0.040, -0.104], [0.084, 0.120, -0.096],
    [0.086, 0.210, -0.092], [0.084, 0.300, -0.094], [0.072, 0.378, -0.086],
    [0.050, 0.428, -0.068],
  ], 0.0098, 22, 170, 8), 'hose');
  for (const [yy, xx, zz] of [[0.150, 0.085, -0.098], [0.290, 0.085, -0.093]]) {
    K.add(at(new THREE.BoxGeometry(0.024, 0.012, 0.019), xx, yy, zz), 'dark');
  }
  return K.merged();
}

/* ================================ 小臂 J3 ================================ */
/**
 * 实拍（左视图）：小臂是**叉形** —— 两块侧板把大臂肘头夹在中间，中间一段过渡铸件，
 * 往前收成细长梁；梁中心线在腕部抬高 42.4 mm（骨架给定）。
 */
function buildForearm() {
  const K = new Kit();

  // 叉形侧板：轮廓画在 (z, y) 平面，圆头抱住 J3 轴，往后伸到过渡段
  const fork = new THREE.Shape();
  fork.absarc(0, 0, 0.0865, 0, Math.PI * 2, false);
  for (const sx of [-1, 1]) {
    K.add(at(plateX(fork, 0.0170, 0.005), sx * 0.0778, 0, 0), 'white');
    K.bolts(sx * 0.0872, 0, 0, 0.0660, 6, 0.0052, 'x', 'grey', Math.PI / 6, 0.004);
  }

  // 过渡段：把两块侧板连起来，收到梁的截面
  K.add(loft([
    { a: 0.055, r1: 0.0778, r2: 0.0660, n: 2.9, c2: 0.008 },
    { a: 0.095, r1: 0.0720, r2: 0.0630, n: 2.9, c2: 0.011 },
    { a: 0.140, r1: 0.0610, r2: 0.0600, n: 2.9, c2: 0.015 },
    { a: 0.168, r1: 0.0560, r2: 0.0590, n: 2.9, c2: 0.017 },
  ], 'z', 44), 'white');

  // 细长梁：中心线从 y 0.018 抬到 0.0424（腕心偏置）
  K.add(loft([
    { a: 0.160, r1: 0.0560, r2: 0.0580, n: 3.5, c2: 0.017 },
    { a: 0.220, r1: 0.0542, r2: 0.0565, n: 3.5, c2: 0.022 },
    { a: 0.280, r1: 0.0524, r2: 0.0545, n: 3.5, c2: 0.028 },
    { a: 0.340, r1: 0.0506, r2: 0.0522, n: 3.5, c2: 0.034 },
    { a: 0.398, r1: 0.0484, r2: 0.0492, n: 3.5, c2: 0.042 },
  ], 'z', 44), 'white');

  // 梁侧面的走线槽（凹槽用深色细条示意）+ 固定螺钉
  for (const sx of [-1, 1]) {
    K.add(at(new THREE.BoxGeometry(0.0018, 0.0130, 0.150), sx * 0.0548, 0.026, 0.300), 'grey');
    for (let i = 0; i < 4; i++) {
      K.add(at(cylX(0.0046, 0.004, 10), sx * 0.0552, 0.006, 0.235 + i * 0.048), 'grey');
    }
  }

  // 走线：沿小臂外侧到腕部
  K.add(rippleTube([
    [0.050, -0.020, -0.068], [0.062, 0.008, -0.030], [0.066, 0.028, 0.060],
    [0.068, 0.046, 0.170], [0.066, 0.058, 0.290], [0.060, 0.070, 0.400],
  ], 0.0092, 18, 150, 8), 'hose');
  return K.merged();
}

/* ================================ 腕部 J4 ================================ */
/**
 * 实拍：腕部是个紧凑模块 —— J4 回转筒（沿小臂轴）+ J5 双颊叉（法兰夹在两颊之间），
 * 法兰面到 J5 轴心 82.9 mm。
 */
function buildWrist() {
  const K = new Kit();

  // J4 回转筒（-Z 方向接小臂）
  K.add(at(cylZ(0.0520, 0.062, 48), 0, 0, -0.028), 'white');
  K.add(at(cylZ(0.0526, 0.005, 48), 0, 0, -0.030), 'grey');       // 分型环

  // J5 双颊叉
  const yoke = new THREE.Shape();
  yoke.moveTo(-0.030, -0.0480);
  yoke.lineTo(0.040, -0.0480);
  yoke.quadraticCurveTo(0.058, -0.0440, 0.060, -0.0240);
  yoke.lineTo(0.060, 0.0240);
  yoke.quadraticCurveTo(0.058, 0.0440, 0.040, 0.0480);
  yoke.lineTo(-0.030, 0.0480);
  yoke.quadraticCurveTo(-0.046, 0.0400, -0.046, 0.0000);
  yoke.quadraticCurveTo(-0.046, -0.0400, -0.030, -0.0480);
  for (const sx of [-1, 1]) {
    K.add(at(plateX(yoke, 0.0135, 0.004), sx * 0.0425, 0, 0), 'white');
    K.add(at(cylX(0.0210, 0.007, 24), sx * 0.0525, 0, 0.000), 'grey');   // J5 轴盖
  }
  // 两颊之间的 J5 轴块
  K.add(at(cylX(0.0300, 0.0710, 32), 0, 0, 0.000), 'white');
  // 法兰座（颊口 → 法兰面）
  K.add(loft([
    { a: 0.036, r1: 0.0420, r2: 0.0420, n: 2.6 },
    { a: 0.055, r1: 0.0360, r2: 0.0360, n: 2.4 },
    { a: 0.072, r1: 0.0330, r2: 0.0330, n: 2.2 },
  ], 'z', 36), 'white');
  return K.merged();
}

/* ================================ 法兰盘 J6 ================================ */
function buildFlange() {
  const K = new Kit();
  K.add(at(cylZ(0.0360, 0.006, 44), 0, 0, -0.0115), 'grey');       // 法兰盘
  K.add(at(cylZ(0.0300, 0.008, 44), 0, 0, -0.0045), 'white');      // 定位凸台
  K.bolts(0, 0, -0.0015, 0.0250, 6, 0.0032, 'z', 'dark', 0, 0.003); // 6×M6
  for (const s of [-1, 1]) K.add(at(cylZ(0.0028, 0.004, 10), 0, s * 0.0330, -0.004), 'dark'); // 定位销孔
  return K.merged();
}

/* ================================ 铭牌贴花 ================================ */
function makeDecal(text, w, h, { bg = null, fg = '#e2001a', font = 'bold 108px Arial', sub = '' } = {}) {
  const cv = document.createElement('canvas');
  cv.width = 512; cv.height = Math.round(512 * h / w);
  const g = cv.getContext('2d');
  if (bg) { g.fillStyle = bg; g.fillRect(0, 0, cv.width, cv.height); }
  else g.clearRect(0, 0, cv.width, cv.height);
  g.fillStyle = fg;
  g.font = font;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, cv.width / 2, sub ? cv.height * 0.38 : cv.height / 2);
  if (sub) {
    g.fillStyle = '#1a1a1a';
    g.font = '46px Arial';
    g.fillText(sub, cv.width / 2, cv.height * 0.74);
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.anisotropy = 4;
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshBasicMaterial({
    map: tex, transparent: true, depthWrite: false, toneMapped: false,
    side: THREE.FrontSide, polygonOffset: true, polygonOffsetFactor: -2,
  });
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
}

/* ================================ 装配 ================================ */
/**
 * @param {THREE.Object3D} root 场景根（用名字找 RIG_Jn）
 * @param {Object} mats {white, grey, dark} 由 GLB 白件派生的同风格材质
 * @returns {Array<THREE.Mesh>}
 */
export function buildIRB1200(root, mats) {
  const out = [];
  const rig = n => root.getObjectByName(n);

  const derived = (base, name, color, rough, metal) => {
    const m = base.clone();
    m.name = name;
    if (m.color) m.color = new THREE.Color(color);
    if ('roughness' in m) m.roughness = rough;
    if ('metalness' in m) m.metalness = metal;
    if (m.emissive) m.emissive = new THREE.Color(0x000000);
    return m;
  };
  const M = {
    white: mats.white,
    grey: mats.grey,
    dark: mats.dark,
    red: mats.red || derived(mats.grey, 'IRB1200_标识红', 0xc8102e, 0.52, 0.04),
    hose: mats.hose || derived(mats.dark, 'IRB1200_线缆', 0x17171a, 0.86, 0.02),
  };
  const SUF = {
    white: '', grey: '·盖板螺栓', dark: '·密封圈',
    red: '·红色标识带', hose: '·线缆包',
  };

  const push = (name, node, kit, cn = '') => {
    for (const kind of ['white', 'grey', 'dark', 'red', 'hose']) {
      if (!kit[kind]) continue;
      const m = new THREE.Mesh(kit[kind], M[kind]);
      m.name = name + (kind === 'white' ? '' : '_' + kind);
      m.userData.cn = cn + (SUF[kind] || '');
      // 线缆包太细，投影对画面没贡献却要跑一遍阴影 pass
      m.castShadow = kind !== 'hose';
      m.receiveShadow = true;
      m.userData.irbPart = true;
      m.userData.noBatch = true;
      m.userData.irbKind = kind;
      node.add(m);
      out.push(m);
    }
  };

  const s = rig('RIG_J1'), j2 = rig('RIG_J2'), j3 = rig('RIG_J3'), j4 = rig('RIG_J4'), j6 = rig('RIG_J6');
  if (!s || !j2 || !j3 || !j4 || !j6) return out;

  // 底座：挂在 J1 的父级（不随 J1 回转）
  const baseNode = new THREE.Group();
  baseNode.name = 'IRB_BASE_NODE';
  baseNode.position.copy(s.position);
  (s.parent || root).add(baseNode);
  push('IRB_BASE', baseNode, buildBase(), '底座');
  push('IRB_J1', s, buildJ1(), '回转座');
  push('IRB_J2_ARM', j2, buildUpperArm(), '大臂');
  push('IRB_J3_FORE', j3, buildForearm(), '小臂');
  push('IRB_J4_WRIST', j4, buildWrist(), '腕部');
  push('IRB_J6_FLANGE', j6, buildFlange(), '法兰盘');

  // 法兰三层改名（否则默认后缀会叫成「盖板螺栓 / 密封圈」）
  for (const c of out) {
    if (c.name === 'IRB_J6_FLANGE') c.userData.cn = '法兰盘';
    else if (c.name === 'IRB_J6_FLANGE_grey') c.userData.cn = '法兰盘·盘体';
    else if (c.name === 'IRB_J6_FLANGE_dark') c.userData.cn = '法兰盘·螺纹孔';
  }

  // 铭牌：底座筒身正面（照片里那张带条码的标签）
  const plate = makeDecal('ABB', 0.072, 0.046, {
    bg: '#f4f4f2', fg: '#e2001a', font: 'bold 116px Arial', sub: 'IRB 1200-5/0.9',
  });
  plate.name = 'IRB_LABEL';
  plate.position.set(0, 0.132, 0.1218);
  plate.renderOrder = 2;
  plate.userData.irbPart = true;
  plate.userData.cn = '底座·ABB 铭牌';
  plate.userData.noBatch = true;
  baseNode.add(plate);
  out.push(plate);

  // 小臂上的一张小 ABB 标（真机腕部附近那张小贴纸）
  const tag = makeDecal('ABB', 0.030, 0.014, { fg: '#e2001a', font: 'bold 140px Arial' });
  tag.name = 'IRB_TAG';
  tag.position.set(0.0525, 0.030, 0.230);
  tag.rotation.y = Math.PI / 2;
  tag.renderOrder = 2;
  tag.userData.irbPart = true;
  tag.userData.cn = '小臂·ABB 标';
  tag.userData.noBatch = true;
  j3.add(tag);
  out.push(tag);

  return out;
}
