import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/**
 * 喷胶阀（回吸式点胶阀）—— 第 113 轮按用户 4 张实拍 1:1 重建
 * ---------------------------------------------------------------------------
 * 依据：
 *   · p1 手持正面 / p2 背面 / p3 正对安装盘 —— 零件构成与比例
 *   · p4 存放实拍（已放进末端放置台最左位）—— 姿态与方位（唯一的姿态基准）
 *
 * 【姿态（由 p4 定死）】
 *   足板坐在坑内两条「台面高度」的定位台上，顶面高出台面 20 mm；
 *   白色阀体朝上立起，高宽比约 2.4:1；橙色驱动板**竖贴**在阀体正面，
 *   中央两级滚花旋钮朝正前方水平伸出；料筒立在 −x 前侧；
 *   橄榄色安装盘落在 +x 侧一根白色立柱顶上（盘面朝上，轴竖直）——
 *   p1 / p3 里它看着是竖的，是因为手持时整机绕水平轴转了 90°，立柱当时是横的；
 *   蓝气管绕向 +z 后方落到台面。出胶嘴从足板中央垂直下穿，落在坑位中央通缝里。
 *
 * 与夹爪 / 吸盘一致的装配原则：整件从台面上方放进最左位，不挂在台板下面。
 *
 * 【坐标系】本文件内部一律用**真实毫米**，y = 0 定在「坑底」，
 * 台面 = y 12（坑深 12 mm），足板 12~32，阀体 32~128。最后统一乘 SEAT_K 折成场景单位。
 *
 * 【尺寸锚点】坑口 64(x) × 100(z)，足板 60 × 92（落进坑口，坐在两条定位台上）
 *   主块 40 × 40 × 50 / 领圈 52 × 44 × 12（比主块宽 30%）/ 上部块 40 × 38 × 34
 *   橙色板 34 × 34 × 7（四角沉头 M4 + 中央两级滚花旋钮 Ø28 / Ø22）
 *   出胶嘴：六角 Ø30 + Ø24 + Ø22 + 滚花 Ø24 + 绿嘴 Ø7 + 针 Ø2.1 × 78
 *   料筒：筒身 Ø30 × 108 + 绿四瓣法兰 + 绿盖，总高约 160（台面以上）
 *   安装盘：白立柱 Ø34 + 橄榄环 外 Ø58 / 内 Ø30 × 10（内圈 6×沉头、外圈 8×Φ5、侧面 2×M5）
 *
 * 【材质注意】本场景没有环境贴图，metalness 一高就发黑（第 109 轮同样踩过），
 * 所以金属件统一压到 0.2~0.35。
 */

const SEAT_K = 2.386016545956327e-3;   // 1 真实 mm → 场景单位

/* ---------------- 材质（按实拍色） ---------------- */
const MATS = {
  pom:    new THREE.MeshStandardMaterial({ color: 0xf0efe7, roughness: 0.64, metalness: 0.03 }),  // 白色 POM 阀体
  pomB:   new THREE.MeshStandardMaterial({ color: 0xe7e5db, roughness: 0.58, metalness: 0.03 }),  // 足板 / 支架 / 轮毂
  olive:  new THREE.MeshStandardMaterial({ color: 0x8a8c5e, roughness: 0.50, metalness: 0.30 }),  // 橄榄色阳极氧化
  orange: new THREE.MeshStandardMaterial({ color: 0xd28b47, roughness: 0.42, metalness: 0.24 }),  // 橙色阳极氧化
  steel:  new THREE.MeshStandardMaterial({ color: 0xc8cdd3, roughness: 0.28, metalness: 0.35 }),  // 不锈钢
  brass:  new THREE.MeshStandardMaterial({ color: 0xc7a349, roughness: 0.34, metalness: 0.32 }),  // 黄铜
  green:  new THREE.MeshStandardMaterial({ color: 0x2e8b3c, roughness: 0.46, metalness: 0.04 }),  // 料筒盖 / 法兰
  tube:   new THREE.MeshStandardMaterial({ color: 0xe9eff3, roughness: 0.18, metalness: 0.0, transparent: true, opacity: 0.30, depthWrite: false }),
  liquid: new THREE.MeshStandardMaterial({ color: 0x9aa2a8, roughness: 0.85, metalness: 0.0 }),
  hose:   new THREE.MeshStandardMaterial({ color: 0xeaf4fa, roughness: 0.08, metalness: 0.0, transparent: true, opacity: 0.52, depthWrite: false }),
  blue:   new THREE.MeshStandardMaterial({ color: 0x2277cf, roughness: 0.50, metalness: 0.05 }),
  white:  new THREE.MeshStandardMaterial({ color: 0xdedcd4, roughness: 0.58, metalness: 0.04 }),  // 白色气路接头
  black:  new THREE.MeshStandardMaterial({ color: 0x24282d, roughness: 0.52, metalness: 0.28 }),  // 孔 / 内六角
};

const NAMES = {
  pom: '喷胶阀 · 阀体', pomB: '喷胶阀 · 足板与支架', olive: '喷胶阀 · 安装盘',
  orange: '喷胶阀 · 驱动模块', steel: '喷胶阀 · 出胶组件', brass: '喷胶阀 · 黄铜接头',
  green: '喷胶阀 · 料筒盖', tube: '喷胶阀 · 料筒', liquid: '喷胶阀 · 胶液',
  hose: '喷胶阀 · 供胶管', blue: '喷胶阀 · 气管', white: '喷胶阀 · 气路接头',
  black: '喷胶阀 · 紧定螺钉',
};

/* ---------------- 几何收集器 ---------------- */
function collector() {
  const bag = new Map();
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3(1, 1, 1);
  const put = (key, geo, pos, rot) => {
    e.set(rot ? rot[0] || 0 : 0, rot ? rot[1] || 0 : 0, rot ? rot[2] || 0 : 0);
    q.setFromEuler(e);
    m4.compose(new THREE.Vector3(pos[0], pos[1], pos[2]), q, sc);
    geo.applyMatrix4(m4);
    if (!bag.has(key)) bag.set(key, []);
    bag.get(key).push(geo);
    return geo;
  };
  const box = (k, w, h, d, x, y, z, rot) => put(k, new THREE.BoxGeometry(w, h, d), [x, y, z], rot);
  const cyl = (k, r, y0, y1, x = 0, z = 0, seg = 32, rBot) =>
    put(k, new THREE.CylinderGeometry(r, rBot === undefined ? r : rBot, y1 - y0, seg), [x, (y0 + y1) / 2, z]);
  const cylX = (k, r, x0, x1, y, z, seg = 24) =>
    put(k, new THREE.CylinderGeometry(r, r, x1 - x0, seg), [(x0 + x1) / 2, y, z], [0, 0, Math.PI / 2]);
  const cylZ = (k, r, z0, z1, x, y, seg = 24) =>
    put(k, new THREE.CylinderGeometry(r, r, z1 - z0, seg), [x, y, (z0 + z1) / 2], [Math.PI / 2, 0, 0]);
  /** 绕 y 轴滚花（竖向轴，如顶部调节旋钮、出胶嘴滚花螺母） */
  const knurlY = (k, r, y0, y1, x = 0, z = 0, n = 26, w = 1.0, t = 0.9) => {
    const cy = (y0 + y1) / 2, h = y1 - y0;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      put(k, new THREE.BoxGeometry(w, h, t), [x + Math.cos(a) * r, cy, z + Math.sin(a) * r], [0, -a, 0]);
    }
  };
  /** 绕 z 轴滚花（水平轴，如阀体正面的旋钮） */
  const knurlZ = (k, r, z0, z1, x = 0, y = 0, n = 24, w = 1.0, t = 0.9) => {
    const cz = (z0 + z1) / 2, h = z1 - z0;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      put(k, new THREE.BoxGeometry(w, t, h), [x + Math.cos(a) * r, y + Math.sin(a) * r, cz], [0, 0, a]);
    }
  };
  /** 沿 z 轴的锥面段（rBot 在 z0，rTop 在 z1），用于旋钮台阶斜切 */
  const taperZ = (k, rBot, rTop, z0, z1, x = 0, y = 0, seg = 28) =>
    put(k, new THREE.CylinderGeometry(rTop, rBot, z1 - z0, seg), [x, y, (z0 + z1) / 2], [Math.PI / 2, 0, 0]);
  const hose = (k, pts, r, seg = 60, rad = 8) => {
    const curve = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(p[0], p[1], p[2])));
    put(k, new THREE.TubeGeometry(curve, seg, r, rad, false), [0, 0, 0]);
  };
  /** 环形（轴 = y）—— 必须传 x/z，否则会造在原点（阀体轴上） */
  const ring = (k, rOut, rIn, y0, y1, x = 0, z = 0, seg = 56) => {
    const pts = [
      new THREE.Vector2(rOut, y0), new THREE.Vector2(rOut, y1),
      new THREE.Vector2(rIn, y1), new THREE.Vector2(rIn, y0), new THREE.Vector2(rOut, y0),
    ];
    return put(k, new THREE.LatheGeometry(pts, seg), [x, 0, z]);
  };
  return { bag, put, box, cyl, cylX, cylZ, taperZ, knurlY, knurlZ, hose, ring };
}

/* ---------------- 关键高度（真实 mm，y = 0 = 坑底，台面 = 12） ---------------- */
const TOP_TABLE = 12;              // 台面
const Y_FOOT = 12;                 // 足板底（坐在坑内两条台面高度的定位台上）
const FOOT_H = 20;                 // 足板厚 20 → 顶面 32
const Y_BODY = Y_FOOT + FOOT_H;    // 32：阀体底
const Y_MAIN = 82;                 // 主块顶 / 领圈底
const Y_COLLAR = 94;               // 领圈顶 / 上部块底
const Y_UPPER = 128;               // 上部块顶
const Y_ORANGE = 105;              // 橙色板中心（88~122）

/**
 * @param {TwinViewer} viewer
 * @param {{x:number,z:number,y:number,ry?:number}} seat  seat.y = 坑底世界高度
 */
export function buildSprayValve(viewer, seat) {
  const C = collector();

  /* ============ A. 足板（落在坑内两条定位台上，顶面高出台面 20 mm） ============ */
  const FW = 60, FD = 92;
  C.box('pomB', FW, FOOT_H - 4, FD, 0, Y_FOOT + (FOOT_H - 4) / 2, 0);      // 主板体 12~28
  C.box('pomB', FW - 4, 4, FD - 4, 0, Y_FOOT + FOOT_H - 2, 0);             // 上沿台阶 28~32
  // 顶面一颗大沉头螺钉（p4 前景可见）
  C.cyl('black', 5.2, 31.4, 31.9, 18, 32, 16);
  C.cyl('steel', 4.4, 31.6, 33.0, 18, 32, 16);

  /* ============ B. 白色阀体：主块 → 领圈 → 上部块（高宽比 2.4:1） ============ */
  C.box('pom', 40, Y_MAIN - Y_BODY, 40, 0, (Y_BODY + Y_MAIN) / 2, 0);      // 主块 32~82
  // 主块正面 2 个小孔（p1 清晰可见）
  C.cyl('black', 2.0, 48, 48.7, -6, -20.2, 12);
  C.cyl('black', 2.0, 48, 48.7, 6, -20.2, 12);
  C.box('pom', 52, Y_COLLAR - Y_MAIN, 44, 0, (Y_MAIN + Y_COLLAR) / 2, 0);  // 领圈 82~94（比主块宽 30%）
  C.box('pom', 40, Y_UPPER - Y_COLLAR, 38, 0, (Y_COLLAR + Y_UPPER) / 2, 0);// 上部块 94~128

  /* ============ C. 橙色驱动板（竖贴在阀体 +z 面，中央旋钮朝 +z 水平伸出） ============
     方位以 p4 为准：站在橙色板这一侧看，料筒在左（−x）、安装盘在右（+x）。
     主块 −z 面留 p1 的 2 个小孔（p1 拍的就是 −z 那一面）。 */
  const OZ0 = 20, OT = 7;                        // 主块 +z 面 z = 20，板厚 7
  C.box('orange', 38, 36, OT, 0, Y_ORANGE, OZ0 + OT / 2);                  // 橙色板 87~123
  const PF = OZ0 + OT;                           // 板外表面 z = +27
  // 四角沉头 M4（轴沿 +z，不能用竖直轴的 cyl）
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
    const px = sx * 15, py = Y_ORANGE + sy * 13.5;
    C.cylZ('black', 3.6, PF - 0.6, PF + 0.15, px, py, 16);                 // 沉头窝
    C.cylZ('steel', 2.8, PF - 1.2, PF, px, py, 14);                        // 螺钉头（略低于板面）
    C.cylZ('black', 1.5, PF - 0.1, PF + 0.06, px, py, 6);                   // 内六角
  }
  // 中央两级滚花旋钮
  C.cylZ('steel', 10, PF, PF + 1.4, 0, Y_ORANGE, 26);                       // 根部台肩 Ø20
  C.cylZ('steel', 11, PF + 1.4, PF + 8, 0, Y_ORANGE, 28);                   // 下段 Ø22
  C.knurlZ('steel', 11, PF + 1.4, PF + 8, 0, Y_ORANGE, 22, 1.0, 0.85);
  C.taperZ('steel', 11, 8.5, PF + 8, PF + 10, 0, Y_ORANGE, 26);             // 斜切过渡 Ø22→Ø17
  C.cylZ('steel', 8.5, PF + 10, PF + 19, 0, Y_ORANGE, 24);                  // 上段 Ø17
  C.knurlZ('steel', 8.5, PF + 10, PF + 19, 0, Y_ORANGE, 18, 0.9, 0.8);
  C.taperZ('steel', 8.5, 6.6, PF + 19, PF + 22, 0, Y_ORANGE, 22);           // 圆头锥肩
  C.taperZ('steel', 6.6, 4.2, PF + 22, PF + 24, 0, Y_ORANGE, 20);           // 圆头顶
  C.cylZ('black', 0.9, PF + 23.4, PF + 24.2, 0, Y_ORANGE, 10);              // 顶部一字槽

  /* ---- 阀体顶面小调节旋钮（p1 / p2 顶部的白色凸台 + 钢滚花帽） ---- */
  C.cyl('pom', 9, Y_UPPER, Y_UPPER + 10, -9, 5, 24);                        // 白凸台
  C.cyl('steel', 8.4, Y_UPPER + 10, Y_UPPER + 22, -9, 5, 28);               // 钢滚花帽
  C.knurlY('steel', 8.4, Y_UPPER + 11, Y_UPPER + 21, -9, 5, 22, 1.0, 0.85);

  /* ============ D. 出胶组件（从足板中央垂直往下，穿坑位中央通缝） ============ */
  C.cyl('steel', 15, Y_BODY - 16, Y_BODY, 0, 0, 6);                         // 六角 30 A/F（16~32，藏在足板内）
  C.cyl('steel', 12, Y_BODY - 22, Y_BODY - 16, 0, 0, 30);                   // 台阶 Ø24
  C.cyl('steel', 11, Y_BODY - 50, Y_BODY - 22, 0, 0, 32);                   // 圆柱 Ø22
  C.cyl('steel', 12, Y_BODY - 60, Y_BODY - 50, 0, 0, 32);                   // 滚花座
  C.knurlY('steel', 12, Y_BODY - 59, Y_BODY - 51, 0, 0, 24, 1.0, 0.85);
  C.cyl('steel', 7, Y_BODY - 66, Y_BODY - 60, 0, 0, 20);                    // 缩颈
  C.cyl('green', 3.6, Y_BODY - 72, Y_BODY - 66, 0, 0, 14);                  // 绿嘴
  C.cyl('steel', 1.05, Y_BODY - 150, Y_BODY - 72, 0, 0, 12);                // 针 Ø2.1 × 78
  C.cyl('steel', 0.30, Y_BODY - 154, Y_BODY - 150, 0, 0, 8, 1.05);          // 针尖锥

  /* ============ E. 侧挂料筒（立在台面上，−x 前侧；黄铜弯头接阀体左下） ============ */
  const SX = -46, SZ = -4;
  C.cyl('white', 9, TOP_TABLE, 28, SX, SZ, 24);                             // 白螺纹接头 Ø18
  C.cyl('brass', 7.5, 28, 36, SX, SZ, 6);                                   // 黄铜六角 Ø15
  C.cyl('brass', 5.5, 36, 44, SX, SZ, 20);                                  // 弯头立管
  C.cylX('brass', 4.5, SX, -24, 42, SZ, 20);                                // 弯头横管 → 阀体
  C.cylX('brass', 6.5, -25, -19, 42, SZ, 6);                                // 端部六角 Ø13
  C.cyl('tube', 15, 42, 150, SX, SZ, 34);                                   // 筒身 Ø30 × 108
  C.cyl('liquid', 13.5, 50, 146, SX, SZ, 28);                               // 胶液
  // 绿四瓣法兰（p1 / p4 显著特征，整体跨距 ≈ 筒径 1.8 倍）
  C.cyl('green', 20, 139, 143, SX, SZ, 30);
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2 + Math.PI / 4;
    C.cyl('green', 8, 139, 143, SX + Math.cos(a) * 19, SZ + Math.sin(a) * 19, 20);
  }
  C.cyl('green', 17, 150, 160, SX, SZ, 28);                                 // 绿盖 Ø34
  C.cyl('green', 5.5, 160, 170, SX, SZ, 18);                                // 绿接头
  C.cyl('green', 7.5, 164, 168, SX, SZ, 18);                                // 接头滚边

  /* ============ F. 橄榄色安装盘（+x 侧，立在白立柱顶上，盘面朝上） ============ */
  const PX = 58, PZ = 2;
  C.box('pomB', 26, 10, 24, 33, 65, PZ);                                    // 白支架臂（阀体 → 立柱）
  C.cyl('pomB', 15, TOP_TABLE, 70, PX, PZ, 40);                             // 白立柱 Ø30
  C.cyl('pomB', 13, 70, 74, PX, PZ, 36);                                    // 柱顶收口 Ø26
  C.ring('olive', 29, 13, 74, 84, PX, PZ, 56);                              // 橄榄环 外Ø58 / 内Ø30 × 10
  C.cyl('pom', 13.2, 74, 86, PX, PZ, 40);                                   // 盘心白芯
  C.cyl('black', 2.6, 85.9, 86.4, PX, PZ, 14);                              // 芯上小孔
  // 内圈 6×沉头 M4（R20）
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.26;
    const px = PX + Math.cos(a) * 19.5, pz = PZ + Math.sin(a) * 19.5;
    C.cyl('black', 3.1, 83.5, 84.15, px, pz, 16);                            // 沉头窝
    C.cyl('steel', 2.7, 83.8, 84.5, px, pz, 14);                            // 螺钉头
    C.cyl('black', 1.4, 84.4, 84.7, px, pz, 6);                             // 内六角
  }
  // 外圈 8×Φ5 通孔（R25.5，留 3.5 mm 边距，不许戳出盘沿）
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.39;
    C.cyl('black', 2.5, 74.6, 83.4, PX + Math.cos(a) * 25.5, PZ + Math.sin(a) * 25.5, 12);
  }
  // 侧面 2 个径向 M5
  C.cylZ('black', 2.4, 24, 31, PX, 79, 12);
  C.cylZ('black', 2.4, -27, -20, PX, 79, 12);

  /* ============ G. 气路接头 + 蓝气管（−x 侧面 → 绕向 +z 后方落到台面） ============ */
  C.cylX('brass', 6, -24, -20, 62, -4, 6);                                  // 金属六角座
  C.cylX('white', 5.4, -31, -24, 62, -4, 18);                               // 白快插
  C.cylX('white', 4.4, -35, -31, 62, -4, 16);                               // 快插锁环
  C.hose('blue', [[-35, 62, -2], [-40, 64, 16], [-34, 46, 36], [-22, 24, 52], [-16, 14, 58]], 2.3, 56, 8);
  C.hose('blue', [[-35, 59, 4], [-43, 56, 20], [-40, 36, 40], [-28, 18, 56], [-24, 14, 62]], 2.3, 56, 8);

  /* ============ H. 供胶管（料筒顶 → 高弧 → 阀体顶面） ============ */
  C.hose('hose', [[SX, 168, SZ], [SX + 1, 186, SZ + 3], [SX + 16, 195, SZ + 10],
                  [SX + 40, 190, SZ + 12], [4, 168, 10], [8, 145, 6],
                  [8, 131, 4]], 3.2, 72, 8);
  C.cyl('brass', 5.6, Y_UPPER, Y_UPPER + 8, 8, 4, 6);                       // 顶面黄铜接头

  /* ---------- 合批 ---------- */
  const group = new THREE.Group();
  group.name = '喷胶阀';
  const meshes = {};
  for (const [key, list] of C.bag) {
    const geo = mergeGeometries(list, false);
    if (!geo) { console.warn('[SprayValve] 合批失败：', key); continue; }
    geo.computeBoundingBox();
    geo.computeBoundingSphere();
    const mesh = new THREE.Mesh(geo, MATS[key]);
    mesh.name = NAMES[key];
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData.cn = NAMES[key];
    mesh.userData.noBatch = true;
    mesh.userData.matOriginal = MATS[key];
    mesh.userData.emissiveOriginal = null;
    group.add(mesh);
    meshes[key] = mesh;
    list.forEach(g => g.dispose());
  }

  /* ---------- 装配到位：足板坐进坑内定位台，其余按本地 mm 抬起 ---------- */
  group.scale.setScalar(SEAT_K);
  group.position.set(seat.x, seat.y, seat.z);
  group.rotation.y = seat.ry !== undefined ? seat.ry : 0;
  viewer.scene.add(group);
  group.updateMatrixWorld(true);
  for (const m of group.children) if (viewer.meshes) viewer.meshes.push(m);

  // 标签不在这里挂（此刻 this.labels 还没初始化），统一走 viewer.js 的 ARM_LABELS。
  return { group, meshes, label: null };
}
