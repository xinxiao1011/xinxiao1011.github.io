import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/**
 * 红外线传感器（M18 圆柱形光电开关）—— 第 94 轮新增
 * ---------------------------------------------------------------------------
 * 用户拿实体照片指出：三根气缸（工装 32 / 31 / 33）的**右边**各装一只圆柱形
 * 红外线传感器，数字孪生里缺这一件，要求 1:1 建出来并按实拍位置装上。
 *
 * 实物结构（用户照片 + M18 圆柱形光电开关公开资料）：
 *   · 镀镍黄铜 **M18×1 螺纹筒身，L = 60 mm**（Pepperl+Fuchs OBT500-18GM60、
 *     Telemecanique XUB 系列、SICK V18 都是这个规格：Φ18 × 60，前脸 PMMA 透镜）；
 *   · 筒身上**两只 M18 锁紧螺母**（金属壳配 24 mm 六角，厚 6 mm，查 SICK 安装说明：
 *     塑料壳用 22 六角、金属壳用 24 六角）；
 *   · 筒身**一前一后两只 M18 锁紧螺母夹住蓝色折弯支架的立板**（第 95 轮改：原来那块
 *     30×26×26 的厚夹块是按照片猜的，实拍其实是一块 2.8 mm 折弯板 —— 见 js/bluebracket.js，
 *     板立在横梁的燕尾 T 型槽里、U 形开槽托住件，本模块只保留两只夹板螺母）；
 *   · 尾端一截**白色塑料尾盖**（Φ15，出线式，侧面带灵敏度电位器 + 黄色 LED），
 *     再接 Φ5 电缆。
 *
 * 1:1 的依据：场景里 1 世界单位 = 1000 mm（台面 09 实测 1.831 世界 = 1831 mm），
 * 所以建模一律用**真实毫米**，最后 group.scale = 0.001。
 *
 * 安装位（tools/qa/probe_cyl63.js 实测三根气缸 bbox）：
 *   工装 32（气缸 3，最左）x −0.9102~−0.8624
 *   工装 31（气缸 2，中间）x −0.6458~−0.6013
 *   工装 33（气缸 1，最右）x −0.4158~−0.3686
 *   三根都是 45×41×432、轴线沿 z（z 1.663~2.100），中心高 y 2.043。
 *   传感器轴 = 气缸右缘 +24 mm（螺母左缘离气缸 11 mm，不穿模）；
 *   轴向沿 z（与气缸平行，感应面朝 +z 即气缸前端），中心高 y 2.045
 *   轴线 z 1.9275，两只螺母夹在 z 1.9230~1.9258 的蓝色支架立板两面。
 */

const MM = 0.001;                     // 1 真实毫米 → 世界单位

/* ---------------- 材质（按实拍色） ---------------- */
const MATS = {
  body:  new THREE.MeshStandardMaterial({ color: 0xc9c4b6, roughness: 0.34, metalness: 0.92 }),  // 镀镍黄铜螺纹筒身
  nut:   new THREE.MeshStandardMaterial({ color: 0xb7bcc2, roughness: 0.28, metalness: 0.95 }),  // 锁紧螺母
  black: new THREE.MeshStandardMaterial({ color: 0x14181d, roughness: 0.42, metalness: 0.22 }),  // 透镜 / 电缆
  white: new THREE.MeshStandardMaterial({ color: 0xe8e6de, roughness: 0.58, metalness: 0.04 }),  // 白色尾盖
  led:   new THREE.MeshStandardMaterial({ color: 0xffb020, roughness: 0.4, metalness: 0.0,
                                          emissive: 0xff9500, emissiveIntensity: 1.4 }),         // 黄色状态 LED
};

const NAMES = {
  body:  '红外线传感器 · 螺纹筒身',
  nut:   '红外线传感器 · 锁紧螺母',
  black: '红外线传感器 · 透镜与电缆',
  white: '红外线传感器 · 尾盖',
  led:   '红外线传感器 · 状态灯',
};

/* ---------------- 关键尺寸（真实 mm，局部 +z = 感应面朝向） ---------------- */
const D = {
  R: 9,               // 筒身 Φ18
  THREAD_R: 9.45,     // 螺纹牙顶 Φ18.9（M18×1 牙高 0.5）
  THREAD_PITCH: 3.0,  // 螺纹肋节距（真实 1 mm 太密，远景看不见，按视觉压到 3.0）
  LEN: 60,            // 筒身 L = 60（M18×60 标准件）
  FACE_R: 7.6,        // 前脸透镜 Φ15.2（筒身端面留 1.4 的金属边）
  NUT_AF: 24,         // 螺母对边 24（金属壳 M18 配 24 六角）
  NUT_T: 6,           // 螺母厚 6
  CAP_R: 7.5,         // 尾盖 Φ15
  CAP_L: 12,          // 尾盖长
  CABLE_R: 2.6,       // 电缆 Φ5.2
};

/* ---------------- 几何收集器：按材质攒，最后合批 ---------------- */
function collector() {
  const bag = new Map();
  const put = (key, geo) => {
    if (!bag.has(key)) bag.set(key, []);
    bag.get(key).push(geo);
  };
  const cyl = (key, r, z0, z1, x0 = 0, y0 = 0, seg = 28) => {
    const g = new THREE.CylinderGeometry(r, r, z1 - z0, seg, 1, false);
    g.rotateX(Math.PI / 2);                       // 轴 y → z
    g.translate(x0, y0, (z0 + z1) / 2);
    put(key, g);
  };
  const tube = (key, rOut, rIn, z0, z1, x0 = 0, y0 = 0, seg = 24) => {
    const g = new THREE.CylinderGeometry(rOut, rOut, z1 - z0, seg, 1, true);
    g.rotateX(Math.PI / 2);
    g.translate(x0, y0, (z0 + z1) / 2);
    put(key, g);
  };
  /** 轴沿 y 的短圆柱（螺钉头 / 电位器 / LED 这类顶面小件） */
  const cylY = (key, r, y0, y1, xc = 0, zc = 0, seg = 14) => {
    const g = new THREE.CylinderGeometry(r, r, y1 - y0, seg, 1, false);
    g.translate(xc, (y0 + y1) / 2, zc);
    put(key, g);
  };
  const hex = (key, across, h, zc, x0 = 0, y0 = 0) => {
    const r = across / 2 / Math.cos(Math.PI / 6);  // 对边 → 外接圆
    const g = new THREE.CylinderGeometry(r, r, h, 6, 1, false);
    g.rotateX(Math.PI / 2);
    g.translate(x0, y0, zc);
    put(key, g);
  };
  const box = (key, sx, sy, sz, x0, y0, z0) => {
    const g = new THREE.BoxGeometry(sx, sy, sz);
    g.translate(x0, y0, z0);
    put(key, g);
  };
  const hose = (key, pts, r, seg = 20, rad = 8) => {
    const curve = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p)));
    put(key, new THREE.TubeGeometry(curve, seg, r, rad, false));
  };
  return { bag, cyl, cylY, tube, hex, box, hose };
}

/* ---------------- 一只传感器（局部坐标，mm） ---------------- */
function oneSensor(C) {
  const R = D.R, L = D.LEN;

  /* 1. 螺纹筒身：Φ18×60，两端各留一小段光面（真实件两端就是光面导角） */
  C.cyl('body', R, -L / 2, -L / 2 + 4, 0, 0, 30);
  C.cyl('body', R, L / 2 - 3, L / 2, 0, 0, 30);
  // 中段筒体（螺纹牙根 Φ18，肋条盖在上面）
  C.tube('body', R - 0.05, 0, -L / 2 + 4, L / 2 - 3, 0, 0, 30);

  /* 2. 螺纹肋：M18×1 的牙，视觉按 2.6 节距排（真实 1 mm 远景会糊成一片） */
  for (let z = -L / 2 + 4.6; z < L / 2 - 3.4; z += D.THREAD_PITCH) {
    C.cyl('body', D.THREAD_R, z, z + 1.1, 0, 0, 18);
  }

  /* 3. 前脸：黑色 PMMA 透镜（略凹进筒身 0.4）+ 一圈金属护边 */
  C.cyl('black', D.FACE_R, L / 2 - 0.7, L / 2 + 0.35, 0, 0, 28);
  C.tube('body', R, 0, L / 2 - 0.7, L / 2, 0, 0, 30);

  /* 4. 两只 M18 锁紧螺母：一前一后**夹住蓝色折弯支架的立板**（第 95 轮改）
   *    立板在 world z 1.9230~1.9258（局部 −4.5~−1.7），螺母贴着立板两面各一只，
   *    与实拍「螺母夹住蓝板」一致；两只螺母都还在螺纹段上（筒身 z −30~+30）。 */
  C.hex('nut', D.NUT_AF, D.NUT_T, -7.5);          // 后螺母 z 1.9170~1.9230
  C.hex('nut', D.NUT_AF, D.NUT_T, 1.3);           // 前螺母 z 1.9258~1.9318

  /* 6. 尾盖：Φ15×12 白色塑料（出线式，侧面有电位器 + 黄色 LED） */
  C.cyl('white', D.CAP_R, -L / 2 - D.CAP_L, -L / 2, 0, 0, 26);
  C.cyl('white', D.CAP_R - 1.2, -L / 2 - D.CAP_L - 1.2, -L / 2 - D.CAP_L, 0, 0, 22);
  // 电位器（顶面小圆盘）+ 黄色 LED（实拍那颗亮着的橙黄小灯）
  C.cylY('black', 2.4, D.CAP_R - 1.4, D.CAP_R + 0.3, 0, -L / 2 - 5.5, 12);
  C.cylY('led', 1.5, D.CAP_R - 1.4, D.CAP_R + 0.1, 0, -L / 2 - 9.5, 10);

  /* 7. 电缆：从尾盖中心引出，向 −z 甩出去再垂下来（避开横梁） */
  C.hose('black', [
    [0, 0, -L / 2 - D.CAP_L - 1],
    [-3, 1, -60],
    [-8, -4, -76],
    [-14, -22, -88],
    [-18, -46, -94],
  ], D.CABLE_R, 22, 8);
}

/**
 * 装三只（每根气缸右边一只）。
 * @param {TwinViewer} viewer
 * @param {Array<{cyl:string,x:number}>} list  [{ cyl:'气缸 1', x:-0.3546 }, ...]
 *        x = 传感器轴线世界 x；y / z 由本模块统一给（见文件头实测）；蓝色支架另装。
 */
export function buildIRSensors(viewer, list) {
  const SENSOR_Y = 2.0455;         // 轴线高（筒身下缘 2.0360，比轨面 2.032 高 4 mm）
  const SENSOR_Z = 1.9275;         // 轴线 z（蓝色支架立板在 1.9230~1.9258，正好被两只螺母夹住）

  const out = [];
  for (const spec of list) {
    const C = collector();
    oneSensor(C);

    const group = new THREE.Group();
    group.name = '红外线传感器 · ' + spec.cyl;
    const meshes = {};
    for (const [key, list2] of C.bag) {
      const geo = mergeGeometries(list2, false);
      if (!geo) { console.warn('[IR] 合批失败：', key); continue; }
      geo.computeBoundingBox();
      geo.computeBoundingSphere();
      const mesh = new THREE.Mesh(geo, MATS[key]);
      mesh.name = NAMES[key] + '（' + spec.cyl + '）';
      mesh.userData.cn = NAMES[key] + '（' + spec.cyl + '）';
      mesh.castShadow = false;   // 小件贴气缸，投影看不出来；省 21 个 shadow draw call
      mesh.receiveShadow = true;
      group.add(mesh);
      meshes[key] = mesh;
      list2.forEach(g => g.dispose());
    }

    group.scale.setScalar(MM);
    group.position.set(spec.x, SENSOR_Y, SENSOR_Z);
    viewer.scene.add(group);        // 世界坐标，不挂 root（root 自带 normalizeScale）
    group.updateMatrixWorld(true);
    for (const m of group.children) viewer.meshes.push(m);

    out.push({ group, meshes, cyl: spec.cyl });
  }

  console.info('[Twin] 红外线传感器 ×' + out.length + ' 装配完成：' +
    out.map(o => o.cyl + ' @x ' + o.group.position.x.toFixed(4)).join(' / '));
  return out;
}
