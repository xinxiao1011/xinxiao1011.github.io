import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/**
 * 下料机械手（气动悬臂式取放机构）—— 第 64 轮：按实拍 1:1 原位重建
 * ---------------------------------------------------------------------------
 * 用户第 64 轮要求：把场景里挂「下料机械手」标签的那组（原 GLB 的 垫板 164/146/136/100 +
 * 方柱 工装34 + 柱顶板 144/39/19）**整组删掉**，在同一个位置按实拍全身图重新建一台
 * 1:1 的下料机械手，并给它挂回「下料机械手」标签。
 *
 * 实拍四张（正面 / 侧面 / 顶端俯视 / 末端仰视）读出的结构，从上到下：
 *   ① 悬臂（X 轴）：矩形铝型材横梁，从柱顶向 +x 伸出，末端挂立式滑台；梁侧面装两个快插；
 *   ② 立柱：**四槽铝型材**（60×31，60 宽面各两条 T 型槽、31 窄面各一条），柱身正面贴
 *      一条竖排端子排（约 10 个端子，细线向下引），柱顶一块方形安装板；
 *   ③ 柱脚：方形**底板**（四角内六角）→ 圆形**法兰**（4×M8）→ 方形**立柱座**，
 *      底板左侧装两个快插接头，蓝管从这里进气；
 *   ④ 立式滑台（Y 轴）：挂件是一块**大矩形铝块**（实拍正面左上印 27-D-U、右上印 15+），
 *      正面 2 颗内六角沉头 + 中间一条滑槽，下端伸出活塞杆；
 *   ⑤ 末端：银色转接板 → 平行气爪（横向本体，正面两颗大沉头，侧面两个 M5 气口）→
 *      爪指滑块 → 两片**白色 SLS 尼龙直角 L 形包夹指**（上臂横伸 + 竖直指板下垂，
 *      内侧贴灰色防滑垫），夹口朝下；
 *   ⑥ 气路：蓝色 PU 气管 + 黑色螺旋护套缠带，从末端一路绕到柱脚快插。
 *
 * 坐标系：内部一律**真实毫米**，原点 = 立柱轴线 ∩ 导轨(工装43)顶面
 *   = 世界 (0.908, 1.6979, 2.177)；+x 指台面右侧（紧式夹爪那边）、+z 指台面后沿、y 向上。
 *   最后统一乘 K 折成场景单位（K = 2.386/1000，与 TwinViewer.normalizeScale 一致）。
 *
 * 竖向尺寸链（mm，y=0 在导轨顶面，与原地块实测对齐）：
 *   底板 0~15 / 法兰 15~45 / 柱座 45~89 / 立柱 89~309（= 原柱顶 2.4352）/
 *   柱顶板 309~322 / 悬臂 322~362 / 滑台块 175~355 /
 *   气爪 TR16X50S 116~170 / 白爪底 24（第 80 轮上收 12 mm，避开底板）
 */

const K = 0.00238555;                                   // 1 mm → 场景单位
const ORIGIN = { x: 0.908, y: 1.6979, z: 2.177 };       // 立柱轴线 ∩ 导轨顶面

/* ---------------- 尺寸链（mm） ---------------- */
const D = {
  base:  { w: 170, d: 140, y0: 0, y1: 15 },
  flange:{ r: 39, y0: 15, y1: 45 },
  riser: { w: 76, d: 76, y0: 45, y1: 89 },
  col:   { hx: 30, hz: 30, y0: 89, y1: 309 },           // 60 × 60 四槽型材
  cap:   { w: 108, d: 96, y0: 309, y1: 322 },
  arm:   { x0: -62, x1: 200, y0: 322, y1: 362, d: 58 },           // 悬臂要伸到滑板处
  /* 立式滑台（第 81 轮）：改成窄幅竖直滑板，与原始 CAD 的「工作台_工装11」1:1 对齐。
   * 工装11 实测世界 54 × 289 × 129 @ x1281~1335 / y2253~2541 / z2120~2249；
   * 本地 = (世界 − 原点) / 2.3856 → x156.4~179.0 / y232.7~353.6 / z−23.9~30.2。 */
  slide: { x0: 156.4, x1: 179.0, y0: 232.7, y1: 353.6, z0: -23.9, z1: 30.2 },
};

/* ========================= 末端夹爪（第 81 轮：整组平躺 / 气爪横置） =========================
 * 用户要求：白色爪指必须装在「工作台_工装16」的位置、与台面保持水平，
 * 不再是竖直吊在滑台下面那一套。
 *
 * 工装16 实测（世界 mm）179 × 111 × 231 @ x1330~1509 / y2044~2155 / z2048~2279
 *   → 本地（除以 2.3856 并减原点）x 176.7~251.8 / y 144.8~191.5 / z −54.1~42.6
 *   【第 83 轮】只有竖向（y / z）沿用这组实测；横向按用户要求改成「贴转接板两端」，
 *   于是本地 x 由 176.7~251.8 变为 160~244（世界 1289.7~1490.1）。
 * 工装11（窄滑板）底面本地 y = 232.7，与工装16 顶面之间 41.2 本地（≈98 mm），
 *   正好塞得下横置的气缸 + 导轨板，所以整组高度 = 210 mm，和 CAD 里两件的间距完全一致。
 *
 * 竖向叠层（本地 y，自下而上）：
 *   144.8 白爪底 → 183.5 爪指竖板顶 → 191.5 上臂顶（= 工装16 顶面）
 *   → 199.5 爪指滑块 → 206.5 线性导轨 → 212 导轨安装板 → 229 横置气缸本体 → 232.7 转接板
 * 横向（第 83 轮按用户截图重排）：整组气爪从「贴转接板右端」挪到 **转接板正下方居中**，
 * 两片白爪分别落在转接板的左右两端下方，爪外缘与板端齐平：
 *   转接板 x 160 ~ 244（宽 84 ≈ 200 mm）；白爪外缘 ±42（= 板端）、内缘 ±28、开口 56（≈134 mm）。
 *   爪指厚 14（≈33 mm）、前后深 50（≈120 mm）—— 与实体照片的比例一致。
 * 气缸轴线改成沿 z 横置（外形 17.5 × 17 × 84 ≈ 42 × 42 × 200），铭牌贴在本体 +x 面。
 */
const G = {
  cx: 202, cz: -5.75,                                      // 转接板中心（本地），气爪整组居中
  yBot: 144.8, yTop: 191.5, yHead: 232.7,
  jaw:  { xo: 42, xi: 28, armIn: 9, yTop: 191.5, yArm: 183.5, yBot: 144.8, depth: 50 },
  sd:   { w: 14, d: 28, y0: 191.5, y1: 199.5, dx: 22.2 },  // 爪指滑块
  rail: { w: 64, d: 21, y0: 199.5, y1: 206.5 },            // 线性导轨
  railP:{ w: 75.1, d: 50, y0: 206.5, y1: 212 },            // 导轨安装板
  wedge:{ w: 24, d: 13, y0: 191.5, y1: 212 },              // 楔块（黄油脂）
  body: { w: 17.5, d: 84, y0: 212, y1: 229 },              // 气缸本体（轴沿 z 横置）
  adp:  { w: 72, d: 46, y0: 229, y1: 232.7 },              // 转接板（贴滑台底法兰）
};


/* ---------------- 材质（按实拍色） ---------------- */
/**
 * AirTAC 铭牌贴图（实拍：白底，竖排 —— AirTAC 蓝 / CYLINDER 绿 / MODEL: TR16X50S 黑）
 * 竖排文字在 canvas 里用 rotate(-90°) 画，读起来是自下而上，与实拍一致。
 */
function makeAirtacPlate() {
  if (typeof document === 'undefined') return MATS.label;
  const W = 128, H = 340;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const g = cv.getContext('2d');
  g.fillStyle = '#f3f5f7'; g.fillRect(0, 0, W, H);
  g.strokeStyle = '#d8dde2'; g.lineWidth = 3; g.strokeRect(1.5, 1.5, W - 3, H - 3);
  g.save();
  g.translate(W / 2, H - 16);
  g.rotate(-Math.PI / 2);          // 文字朝上排
  g.textBaseline = 'middle';
  g.font = '700 30px "Arial Narrow", Arial, sans-serif';
  g.fillStyle = '#1a5fb4'; g.fillText('AirTAC', 0, -16);
  const wA = g.measureText('AirTAC').width;
  g.font = '700 24px "Arial Narrow", Arial, sans-serif';
  g.fillStyle = '#1c9c62'; g.fillText('CYLINDER', wA + 12, -18);
  g.font = '400 15px Arial, sans-serif';
  g.fillStyle = '#4a5158'; g.fillText('MODEL:', 0, 16);
  g.font = '700 22px "Arial Narrow", Arial, sans-serif';
  g.fillStyle = '#1b2026'; g.fillText('TR16X50S', 62, 16);
  g.restore();
  const tex = new THREE.CanvasTexture(cv);
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.62, metalness: 0.05 });
}

const MATS = {
  alu:   new THREE.MeshStandardMaterial({ color: 0xc9ced5, roughness: 0.4,  metalness: 0.55 }), // 阳极氧化铝（型材 / 悬臂 / 滑台）
  aluD:  new THREE.MeshStandardMaterial({ color: 0x9aa2ac, roughness: 0.52, metalness: 0.5  }), // 深一号的机加工面 / 滑槽
  aluL:  new THREE.MeshStandardMaterial({ color: 0xdfe4ea, roughness: 0.32, metalness: 0.58 }), // 亮边 / 端盖 / 法兰 / 爪指滑块
  steel: new THREE.MeshStandardMaterial({ color: 0xbcc3ca, roughness: 0.34, metalness: 0.62 }), // 活塞杆 / 螺栓
  pla:   new THREE.MeshStandardMaterial({ color: 0xeeece2, roughness: 0.78, metalness: 0.02 }), // 白色 3D 打印夹爪
  brass: new THREE.MeshStandardMaterial({ color: 0xc9a53a, roughness: 0.32, metalness: 0.9  }), // 铜色快插接头
  pu:    new THREE.MeshStandardMaterial({ color: 0x1f6fce, roughness: 0.45, metalness: 0.05 }), // 蓝色 PU 气管
  black: new THREE.MeshStandardMaterial({ color: 0x14181d, roughness: 0.55, metalness: 0.35 }), // 螺旋护套 / 电缆 / 端子
  label: new THREE.MeshStandardMaterial({ color: 0xf2f4f6, roughness: 0.85, metalness: 0.0  }), // 白底铭牌
  // 【坑】按语义分的部件键必须都在这里登记，否则 MATS[key] 为 undefined，
  // Mesh 会退化成默认白色无光照材质 —— 模型会整片发白、失去明暗（第 64 轮踩过一次）。
  base:  new THREE.MeshStandardMaterial({ color: 0xc2c8cf, roughness: 0.46, metalness: 0.52 }), // 柱脚底板
  col:   new THREE.MeshStandardMaterial({ color: 0xcdd2d8, roughness: 0.38, metalness: 0.56 }), // 四槽型材立柱
  cap:   new THREE.MeshStandardMaterial({ color: 0xc6ccd3, roughness: 0.42, metalness: 0.55 }), // 柱顶安装板
  arm:   new THREE.MeshStandardMaterial({ color: 0xd2d7dd, roughness: 0.36, metalness: 0.56 }), // 悬臂横梁
  slide: new THREE.MeshStandardMaterial({ color: 0xbcc2c9, roughness: 0.44, metalness: 0.5  }), // 立式滑台大块
  grip:  new THREE.MeshStandardMaterial({ color: 0xa9b1ba, roughness: 0.48, metalness: 0.45 }), // 气爪导轨座本体
  // —— 第 80 轮：末端 1:1 重建新增 ——
  rail:  new THREE.MeshStandardMaterial({ color: 0xe6e9ec, roughness: 0.16, metalness: 0.9  }), // 线性导轨磨光面
  grease:new THREE.MeshStandardMaterial({ color: 0xc79a2e, roughness: 0.55, metalness: 0.05 }), // 楔块上的黄油脂
  pcb:   new THREE.MeshStandardMaterial({ color: 0x2f8f4e, roughness: 0.5,  metalness: 0.1  }), // 爪根绿色小板
};
MATS.nameplate = makeAirtacPlate();                    // 实拍铭牌（带贴图，单独一档材质）

/* 第 84 轮：STL 版下料机械手（js/unloadarm_stl.js）要复用这套材质，
 * 否则两边色调对不上（STL 拆出来的立柱 / 横梁 / 白爪各按语义取色）。 */
export { MATS as UNLOAD_MATS };

const NAMES = {
  base:  '下料机械手 · 底板与柱脚法兰',
  col:   '下料机械手 · 铝型材立柱',
  cap:   '下料机械手 · 柱顶安装板',
  arm:   '下料机械手 · 悬臂横梁',
  slide: '下料机械手 · 立式滑台',
  alu:   '下料机械手 · 铝制本体',
  aluD:  '下料机械手 · 深色机加工面',
  aluL:  '下料机械手 · 亮边与端盖',
  steel: '下料机械手 · 活塞杆与螺栓',
  grip:  '下料机械手 · 气爪导轨座',
  rail:  '下料机械手 · 线性导轨',
  grease:'下料机械手 · 楔块润滑脂',
  pcb:   '下料机械手 · 爪根感应板',
  pla:   '下料机械手 · 白色 L 形包夹指',
  brass: '下料机械手 · 快插与节流阀',
  pu:    '下料机械手 · PU 气管',
  black: '下料机械手 · 螺旋护套与电缆',
  label: '下料机械手 · 铭牌与端子排',
  nameplate: '下料机械手 · AirTAC TR16X50S 铭牌',
};

/* ---------------- 几何收集器（按材质合批） ---------------- */
function collector() {
  const bag = new Map();
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(1, 1, 1);
  const put = (key, geo0, pos, rot) => {
    // ExtrudeGeometry 是非索引几何、Box/Cylinder 是索引几何，混着 merge 会报
    // "All geometries must have compatible attributes" —— 统一转非索引再攒。
    const geo = geo0.index ? geo0.toNonIndexed() : geo0;
    if (geo !== geo0) geo0.dispose();
    e.set(rot ? rot[0] || 0 : 0, rot ? rot[1] || 0 : 0, rot ? rot[2] || 0 : 0);
    q.setFromEuler(e);
    m4.compose(new THREE.Vector3(pos[0], pos[1], pos[2]), q, s);
    geo.applyMatrix4(m4);
    if (!bag.has(key)) bag.set(key, []);
    bag.get(key).push(geo);
    return geo;
  };
  const box = (k, w, h, d, x, y, z, rot) => put(k, new THREE.BoxGeometry(w, h, d), [x, y, z], rot);
  const cyl = (k, r, y0, y1, x = 0, z = 0, seg = 20) =>
    put(k, new THREE.CylinderGeometry(r, r, y1 - y0, seg), [x, (y0 + y1) / 2, z]);
  const cylX = (k, r, x0, x1, y, z, seg = 20) =>
    put(k, new THREE.CylinderGeometry(r, r, x1 - x0, seg), [(x0 + x1) / 2, y, z], [0, 0, Math.PI / 2]);
  const cylZ = (k, r, z0, z1, x, y, seg = 20) =>
    put(k, new THREE.CylinderGeometry(r, r, z1 - z0, seg), [x, y, (z0 + z1) / 2], [Math.PI / 2, 0, 0]);
  const hex = (k, r, y0, y1, x, z) => put(k, new THREE.CylinderGeometry(r, r, y1 - y0, 6), [x, (y0 + y1) / 2, z]);
  const hexX = (k, r, x0, x1, y, z) => put(k, new THREE.CylinderGeometry(r, r, x1 - x0, 6), [(x0 + x1) / 2, y, z], [0, 0, Math.PI / 2]);
  const hexZ = (k, r, z0, z1, x, y) => put(k, new THREE.CylinderGeometry(r, r, z1 - z0, 6), [x, y, (z0 + z1) / 2], [Math.PI / 2, 0, 0]);
  const hose = (k, pts, r, seg = 60, rad = 8) => {
    const curve = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(p[0], p[1], p[2])));
    put(k, new THREE.TubeGeometry(curve, seg, r, rad, false), [0, 0, 0]);
    return curve;
  };
  const spiral = (k, p0, p1, radius, pitch, turns, r = 1.3) => {
    const a = new THREE.Vector3(...p0), b = new THREE.Vector3(...p1);
    const dir = b.clone().sub(a);
    const len = dir.length();
    dir.normalize();
    const up = Math.abs(dir.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
    const n1 = new THREE.Vector3().crossVectors(dir, up).normalize();
    const n2 = new THREE.Vector3().crossVectors(dir, n1).normalize();
    const pts = [];
    const N = Math.round(turns * 18);
    for (let i = 0; i <= N; i++) {
      const t = i / N, ang = t * turns * Math.PI * 2;
      pts.push(a.clone().addScaledVector(dir, len * t)
        .addScaledVector(n1, Math.cos(ang) * radius)
        .addScaledVector(n2, Math.sin(ang) * radius));
    }
    put(k, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), N, r, 6, false), [0, 0, 0]);
  };
  const plate = (k, pts2, thick, z) => {
    const shape = new THREE.Shape(pts2.map(p => new THREE.Vector2(p[0], p[1])));
    const geo = new THREE.ExtrudeGeometry(shape, { depth: thick, bevelEnabled: false });
    geo.translate(0, 0, z - thick / 2);
    return put(k, geo, [0, 0, 0]);
  };
  return { bag, put, box, cyl, cylX, cylZ, hex, hexX, hexZ, hose, spiral, plate };
}

/**
 * 建模 + 装配
 * @param {TwinViewer} viewer
 */
export function buildUnloadArm(viewer) {
  const C = collector();

  /* ============================================================
   * A. 柱脚：底板 → 圆法兰 → 立柱座
   * ============================================================ */
  const b = D.base;
  C.box('alu', b.w, b.y1 - b.y0, b.d, 0, (b.y0 + b.y1) / 2, 0);              // 方底板 170×15×140
  C.box('aluD', b.w - 6, 2.5, b.d - 6, 0, b.y1 - 0.2, 0);                       // 板面下沉台阶
  // 底板四角内六角（锁在台面 T 型槽上）
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    C.cyl('steel', 6.5, b.y1 - 0.5, b.y1 + 2.5, sx * 70, sz * 55);
  }
  // 圆法兰 Φ78 + 4×M8
  C.cyl('aluL', D.flange.r, D.flange.y0, D.flange.y1, 0, 0, 40);
  C.cyl('alu', D.flange.r - 5, D.flange.y1, D.flange.y1 + 1.5, 0, 0, 40);
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + i * Math.PI / 2;
    C.hex('steel', 6, D.flange.y1, D.flange.y1 + 4, Math.cos(a) * 30, Math.sin(a) * 30);
  }
  // 立柱座
  C.box('alu', D.riser.w, D.riser.y1 - D.riser.y0, D.riser.d, 0, (D.riser.y0 + D.riser.y1) / 2, 0);
  C.box('aluL', D.riser.w + 2, 3, D.riser.d + 2, 0, D.riser.y1 - 1.5, 0);

  /* ============================================================
   * B. 立柱：四槽铝型材 60×31
   *    60 宽面（±z）各两条 T 槽，31 窄面（±x）各一条；槽 = 深色凹条 + 两侧亮唇
   * ============================================================ */
  const c = D.col;
  const ch = c.y1 - c.y0;
  C.box('col', c.hx * 2, ch, c.hz * 2, 0, (c.y0 + c.y1) / 2, 0);            // 柱体
  const slotZ = (sign, x) => {                                               // 在 ±z 面上开槽
    const zf = sign * c.hz;
    C.box('aluD', 12, ch - 8, 3.2, x, (c.y0 + c.y1) / 2, zf - sign * 1.6);   // 槽底（压深 3.2）
    for (const dx of [-6.6, 6.6]) C.box('aluL', 2.4, ch - 8, 1.4, x + dx, (c.y0 + c.y1) / 2, zf - sign * 0.7);
  };
  const slotX = (sign, z) => {                                               // 在 ±x 面上开槽
    const xf = sign * c.hx;
    C.box('aluD', 3.2, ch - 8, 10, xf - sign * 1.6, (c.y0 + c.y1) / 2, z);
    for (const dz of [-5.5, 5.5]) C.box('aluL', 1.4, ch - 8, 2.2, xf - sign * 0.7, (c.y0 + c.y1) / 2, z + dz);
  };
  for (const sx of [-1, 1]) for (const x of [-15, 15]) slotZ(sx, x);
  for (const sx of [-1, 1]) for (const z of [-15, 15]) slotX(sx, z);

  // 柱身正面（−z）端子排：竖条 + 10 个端子 + 细线
  const TZ = -c.hz - 3.0;
  C.box('aluD', 24, 130, 5, 0, 205, TZ);                     // 导轨底座
  for (let i = 0; i < 9; i++) {
    const ty = 148 + i * 13.5;
    C.box('aluL', 19, 9, 6.5, 0, ty, TZ - 1.2);              // 端子块（灰白）
    C.box('black', 19, 1.4, 6.8, 0, ty + 3.6, TZ - 1.2);     // 端子压线缝
  }
  C.box('label', 22, 10, 0.6, 0, 272, -c.hz - 0.4);         // 柱身铭牌（白底）
  // 端子排引出的细线（往下收进柱座）
  for (let i = 0; i < 4; i++) {
    C.hose('black', [[-6 + i * 4, 142, TZ - 4], [-8 + i * 3, 118, TZ - 7],
      [-10 + i * 2, 100, -c.hz - 10], [-12, 92, -c.hz - 14]], 1.1, 18, 5);
  }

  /* ============================================================
   * C. 柱顶安装板 + 悬臂横梁
   * ============================================================ */
  const p = D.cap;
  C.box('alu', p.w, p.y1 - p.y0, p.d, 0, (p.y0 + p.y1) / 2, 0);
  C.box('aluL', p.w - 6, 1.6, p.d - 6, 0, p.y1 + 0.8, 0);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    C.cyl('steel', 5.2, p.y1, p.y1 + 2.4, sx * 40, sz * 34);   // 柱顶板 4 颗内六角
  }

  const a = D.arm;
  const armLen = a.x1 - a.x0;
  C.box('arm', armLen, a.y1 - a.y0, a.d, (a.x0 + a.x1) / 2, (a.y0 + a.y1) / 2, 0);      // 横梁本体
  C.box('aluL', 5, a.y1 - a.y0 + 2, a.d + 2, a.x0 - 2.5, (a.y0 + a.y1) / 2, 0);          // 左端封板
  C.box('aluL', 5, a.y1 - a.y0 + 2, a.d + 2, a.x1 + 2.5, (a.y0 + a.y1) / 2, 0);          // 右端封板
  // 梁面安装螺栓（实拍一排内六角）
  for (const bx of [-40, 0, 40, 80, 120, 160, 190]) {
    C.cyl('steel', 4.6, a.y1, a.y1 + 2.2, bx, -18);
    C.cyl('steel', 4.6, a.y1, a.y1 + 2.2, bx, 18);
  }
  // 梁下加强托块（跨在柱顶上）
  C.box('aluD', 74, 30, 46, -18, a.y0 - 15, 0);
  // 梁左侧两个快插（实拍梁左端那两颗，蓝管在此折回）
  for (const fz of [-16, 16]) {
    C.hexX('brass', 7, a.x0 - 8, a.x0, 31, fz);
    C.cylX('brass', 4.4, a.x0 - 16, a.x0 - 8, 31, fz);
  }

  /* ============================================================
   * D. 立式滑台：大矩形铝块（实拍 27-D-U / 15+ 那块）
   * ============================================================ */
  const s = D.slide;
  const sw = s.x1 - s.x0, sd = s.z1 - s.z0;
  const scx = (s.x0 + s.x1) / 2, scy = (s.y0 + s.y1) / 2, scz = (s.z0 + s.z1) / 2;
  C.box('slide', sw, s.y1 - s.y0, sd, scx, scy, scz);                       // 滑板本体 22.6×121×54
  C.box('aluL', sw + 1.6, 3.6, sd + 1.6, scx, s.y1 - 1.8, scz);             // 顶端法兰（接悬臂）
  C.box('aluL', sw + 1.6, 3.6, sd + 1.6, scx, s.y0 + 1.8, scz);             // 底端法兰（接气爪转接板）
  // −z 面：竖向直线导轨 + 上下两个滑块 + 压条
  C.box('rail', 9, s.y1 - s.y0 - 26, 2.4, scx, scy, s.z0 - 1.2);
  for (const ry of [s.y0 + 32, s.y1 - 44]) {
    C.box('aluL', 15, 18, 5.0, scx, ry, s.z0 - 2.5);
    C.box('aluD', 11.6, 0.8, 5.2, scx, ry + 5.2, s.z0 - 2.6);
    C.box('aluD', 11.6, 0.8, 5.2, scx, ry - 5.2, s.z0 - 2.6);
  }
  // 板面 4 颗内六角（前后各两颗）
  for (const sy of [s.y1 - 24, s.y1 - 76]) {
    for (const dx of [-5.5, 5.5]) C.cylZ('steel', 3.2, s.z0 - 0.4, s.z0 + 2.0, scx + dx, sy);
  }
  // 白色印刷标牌（“27-D-U” 竖排 + “15+” 小方标，缩到板宽之内）
  C.box('label', 7, 26, 0.6, scx - 4.6, s.y1 - 48, s.z0 - 0.5);
  C.box('label', 6, 6, 0.6, scx + 4.6, s.y1 - 24, s.z0 - 0.5);
  // 磁性开关两条（贴在滑板 −x 侧面）
  for (const fy of [s.y1 - 34, s.y1 - 88]) C.box('black', 5, 16, 5, s.x0 - 2.4, fy, scz + 12);
  // +x 侧面两个 M5 快插
  for (const fy of [s.y1 - 30, s.y1 - 80]) {
    C.hexX('brass', 5.6, s.x1, s.x1 + 4.5, fy, scz - 6);
    C.cylX('brass', 3.6, s.x1 + 4.5, s.x1 + 10, fy, scz - 6);
  }

  /* ============================================================
   * E. 末端夹爪（第 81 轮：整组平躺 · 气爪横置 → 对齐「工作台_工装16」）
   *    144.8 白爪底 → 183.5 竖板顶 → 191.5 上臂顶（= 工装16 顶面）
   *    → 199.5 爪指滑块 → 206.5 线性导轨 → 212 导轨安装板
   *    → 229 横置气缸本体 → 232.7 转接板（贴工装11 底面）
   * ============================================================ */
  const gj = G.jaw, gsd = G.sd, grl = G.rail, grp = G.railP,
        gw = G.wedge, gb = G.body, ga = G.adp;
  const MX = G.cx, MZ = G.cz;

  /* ① 转接板：从滑板底法兰向 +x 悬出，把整组气爪吊住（x 160~244） */
  C.box('aluL', 84, ga.y1 - ga.y0, 46, 202, (ga.y0 + ga.y1) / 2, -3);
  for (const dx of [3, 13]) for (const dz of [-12, 10]) {
    C.cyl('steel', 3.2, ga.y1 - 1.0, ga.y1 + 1.2, 160 + dx, dz);      // 向上锁滑板
  }
  for (const dx of [-10.25, 9.75]) for (const dz of [-16, 12]) {
    C.cyl('steel', 3.2, ga.y0 - 1.0, ga.y0 + 1.2, MX + dx, dz);        // 向下锁气缸（跟着本体走）
  }

  /* ② 横置气缸本体（轴线沿 z）：外形 17.5 × 17 × 84 ≈ 42 × 42 × 200 */
  C.box('grip', gb.w, gb.y1 - gb.y0, gb.d, MX, (gb.y0 + gb.y1) / 2, MZ);
  // 前后端盖（略大一圈）
  for (const sz of [-1, 1]) {
    C.box('aluL', gb.w + 2.2, gb.y1 - gb.y0 + 2.2, 3.4, MX,
      (gb.y0 + gb.y1) / 2, MZ + sz * (gb.d / 2 - 1.7));
  }
  // 本体顶面 4 颗内六角（锁进转接板）
  for (const dx of [-5.5, 5.5]) for (const dz of [-26, 26]) {
    C.cyl('steel', 2.6, gb.y1 - 0.6, gb.y1 + 0.9, MX + dx, MZ + dz);
  }
  // 铭牌（+x 面，34 × 11，贴图见 makeAirtacPlate）
  {
    const pg = new THREE.PlaneGeometry(34, 11);
    pg.rotateY(Math.PI / 2);                                          // 法线指向 +x
    C.put('nameplate', pg, [MX + gb.w / 2 + 0.4, (gb.y0 + gb.y1) / 2, MZ - 4]);
  }

  /* ③ 导轨安装板 + 水平线性导轨 + 中央楔块（实拍中间那坨黄油脂） */
  C.box('grip', grp.w, grp.y1 - grp.y0, grp.d, MX, (grp.y0 + grp.y1) / 2, MZ - 4);
  for (const dx of [-32, 32]) for (const dz of [-18, 18]) {
    C.cyl('steel', 2.6, grp.y1 - 0.4, grp.y1 + 1.1, MX + dx, MZ - 4 + dz);
  }
  C.box('rail', grl.w, grl.y1 - grl.y0, grl.d, MX, (grl.y0 + grl.y1) / 2, MZ - 4);
  for (const dx of [-31, 31]) C.box('aluD', 1.2, 2.0, grl.d - 4, MX + dx, grl.y1 - 1.0, MZ - 4);
  C.box('grip', gw.w, gw.y1 - gw.y0, gw.d, MX, (gw.y0 + gw.y1) / 2, MZ - 4);
  C.box('grease', gw.w - 4, 5.5, 1.4, MX, gw.y0 + 5, MZ - 4 - gw.d / 2 + 0.5);
  C.box('grease', gw.w - 4, 1.4, gw.d - 4, MX, gw.y1 - 2.4, MZ - 4);

  /* ④ 爪指滑块 ×2（承导轨滑块与白色爪指） */
  for (const sg of [-1, 1]) {
    C.box('aluL', gsd.w, gsd.y1 - gsd.y0, gsd.d, MX + sg * gsd.dx, (gsd.y0 + gsd.y1) / 2, MZ - 4);
    C.box('aluD', gsd.w - 3, 1.2, gsd.d - 3, MX + sg * gsd.dx, gsd.y1 - 0.6, MZ - 4);
    for (const dz of [-9, 9]) {
      C.cyl('black', 1.7, gsd.y0 - 0.2, gsd.y0 + 1.2, MX + sg * (gsd.dx + 3.4), MZ - 4 + dz);
    }
  }

  /* ⑤ 两片白色 L 形包夹指（上臂朝内 + 竖板下垂 + 内侧 16 道横纹） */
  const JD = gj.depth, JZ = MZ - 4;
  for (const sg of [-1, 1]) {
    let poly = [
      [gj.armIn, gj.yTop], [gj.xo, gj.yTop], [gj.xo, gj.yBot],
      [gj.xi, gj.yBot], [gj.xi, gj.yArm], [gj.armIn, gj.yArm],
    ].map(([px, py]) => [MX + sg * px, py]);
    // 镜像后绕向会反，ExtrudeGeometry 的法线会朝内 → 统一成逆时针
    let a2 = 0;
    for (let i = 0; i < poly.length; i++) {
      const [x1, y1] = poly[i], [x2, y2] = poly[(i + 1) % poly.length];
      a2 += x1 * y2 - x2 * y1;
    }
    if (a2 < 0) poly = poly.slice().reverse();
    C.plate('pla', poly, JD, JZ);
    // 竖板外缘与底边的圆角
    C.box('pla', 3.0, 3.0, JD - 2, MX + sg * (gj.xo - 1.5), gj.yBot + 1.5, JZ);
    // 内侧横纹 16 道（铺满摩擦面）
    for (let i = 0; i < 16; i++) {
      C.box('pla', 0.6, 1.0, JD - 3, MX + sg * (gj.xi - 0.3), gj.yBot + 2.6 + i * 2.3, JZ);
    }
    // 上臂顶面 2 颗内六角（前后排布）
    for (const dz of [-9, 9]) C.cyl('black', 2.1, gj.yTop - 1.4, gj.yTop + 0.6, MX + sg * (gj.xo - 4.2), JZ + dz);
    // 爪根绿色感应小板
    if (sg > 0) C.box('pcb', 7, 8, 1.6, MX + gj.xi - 1.2, gj.yArm + 3.5, JZ - JD / 2 - 0.8);
  }

  /* ⑥ 气路件：黑色旋转快插 ×2（本体 +x 侧）+ 铜色节流阀 ×2（安装板 +x 端） */
  for (const [dz, vy] of [[-32, 216.5], [22, 214.5]]) {
    C.hexX('black', 4.8, MX + gb.w / 2, MX + gb.w / 2 + 4.5, vy, MZ + dz);
    C.cylX('black', 5.8, MX + gb.w / 2 + 4.5, MX + gb.w / 2 + 8.5, vy, MZ + dz);
    C.cylX('aluL', 3.2, MX + gb.w / 2 + 8.5, MX + gb.w / 2 + 10.5, vy, MZ + dz);
  }
  for (const dz of [-20, 2]) {
    C.hexX('brass', 4.2, MX + grp.w / 2, MX + grp.w / 2 + 6, 209, MZ - 4 + dz);
    C.put('aluL', new THREE.CylinderGeometry(5.6, 5.6, 4.0, 14),
      [MX + grp.w / 2 + 8.6, 209, MZ - 4 + dz], [0, 0, Math.PI / 2]);
  }

  /* ============================================================
   * F. 气路：气爪气口 → 贴滑板右侧上行 → 悬臂 → 立柱左侧 → 柱脚快插
   * ============================================================ */
  C.hose('pu', [[MX + gb.w / 2 + 10.5, 216.5, MZ - 32], [224, 232, -24], [s.x1 + 16, 262, -8],
    [s.x1 + 12, 310, -10], [s.x1 + 4, 338, -10]], 1.4, 44);
  C.hose('pu', [[MX + gb.w / 2 + 10.5, 214.5, MZ + 22], [226, 234, 14], [s.x1 + 18, 268, 10],
    [s.x1 + 12, 316, 2], [s.x1 + 4, 342, 2]], 1.4, 44);


  const R = 1.9;
  // 滑台右侧快插 → 翻过悬臂上方 → 横穿到左侧 → 沿立柱左前下行到柱脚接头
  C.hose('pu', [[s.x1 + 12, s.y1 - 46, scz - 8], [s.x1 + 14, s.y1 + 4, scz - 14],
    [s.x1 + 8, a.y1 + 8, scz - 6], [40, a.y1 + 12, -34], [-16, a.y1 + 6, -34],
    [-42, 300, -34], [-50, 220, -30], [-52, 130, -28], [-46, 40, -24], [-40, 22, -14]], 1.2, 64);
  C.hose('pu', [[s.x1 + 12, s.y1 - 84, scz - 8], [s.x1 + 13, s.y1 - 30, scz - 16],
    [s.x1 + 8, a.y1 + 2, scz - 10], [36, a.y1 + 2, -40], [-20, a.y1 - 4, -38],
    [-44, 292, -36], [-50, 210, -32], [-54, 120, -30], [-48, 34, -26], [-42, 26, -16]], 1.2, 64);
  // 悬臂左端两个快插 → 向下折回立柱左侧
  C.hose('pu', [[a.x0 - 16, 31, -16], [a.x0 - 26, 18, -22], [a.x0 - 18, -4, -26],
    [-60, 40, -28], [-52, 150, -30], [-56, 240, -30]], 1.1, 40);
  C.hose('pu', [[a.x0 - 16, 31, 16], [a.x0 - 28, 16, 22], [a.x0 - 20, -6, 26],
    [-62, 30, 24], [-58, 140, 26], [-60, 236, 28]], 1.1, 40);

  // 柱脚两个快插（−x 面）+ 进气蓝管
  for (const fy of [24, 56]) {
    C.hexX('brass', 8, -D.riser.w / 2 - 8, -D.riser.w / 2, fy, -6);
    C.cylX('brass', 5, -D.riser.w / 2 - 16, -D.riser.w / 2 - 8, fy, -6);
    C.cylX('pu', 3, -D.riser.w / 2 - 26, -D.riser.w / 2 - 16, fy, -6);
  }
  C.hose('pu', [[-62, 30, -5], [-71, 27, -9], [-72, 22, -15], [-66, 18, -23], [-61, 16, -30]], 1.7, 28);

  // 黑色电缆 + 螺旋护套（沿立柱左前侧那一段缠带）
  C.hose('black', [[s.x0 - 6, 200, scz + 12], [30, 150, -18], [0, 100, -26],
    [-18, 60, -28], [-24, 30, -26]], 1.5, 48);
  C.spiral('black', [-50, 250, -30], [-47, 60, -27], 5.5, 5, 24, 0.85);

  /* ---------- 合批 ---------- */
  const group = new THREE.Group();
  group.name = '下料机械手';
  const meshes = {};
  for (const [key, list] of C.bag) {
    const geo = mergeGeometries(list, false);
    if (!geo) { console.warn('[Unload] 合批失败：', key); continue; }
    geo.computeBoundingBox();
    geo.computeBoundingSphere();
    const mesh = new THREE.Mesh(geo, MATS[key]);
    mesh.name = NAMES[key];
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData.cn = NAMES[key];
    group.add(mesh);
    meshes[key] = mesh;
    list.forEach(g2 => g2.dispose());
  }

  group.scale.setScalar(K);
  group.position.set(ORIGIN.x, ORIGIN.y, ORIGIN.z);
  /* 第 89 轮用户指令：整机绕立柱轴线后转 180°，白色 L 形包夹指指向「传送带二」
   * （工作台_台面09）。这是常驻姿态，除非收到新指令不再改动。
   * 与 js/unloadarm_stl.js 的 REST_YAW_DEG 保持一致（本文件只在 STL 加载失败时兜底）。 */
  group.rotation.y = Math.PI;
  viewer.scene.add(group);                   // 世界坐标，不挂 root（root 自带 normalizeScale）
  group.updateMatrixWorld(true);
  for (const m of group.children) viewer.meshes.push(m);

  return { group, meshes };
}
