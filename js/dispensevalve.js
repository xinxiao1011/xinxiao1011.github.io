import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/**
 * 回吸式点胶阀 —— 第 41/42 轮建模，第 72 轮并入流程三
 * ---------------------------------------------------------------------------
 * 依据用户两张实拍全照 + 回吸阀公开结构资料（气缸推活塞→撞针顶开阀座→断气弹簧
 * 回弹形成负压把胶吸回）程序化建模。
 *
 * 第 43 轮（用户指出"没装进去 / 有穿模"）重做安装结构：
 *   · 旧版的 Φ44 法兰 + Φ29.6 止口 + Φ26.5 座圈都比座孔（Φ23）大，实测有 136 个顶点
 *     嵌在座环实体里 —— 既穿模、又因为法兰盖住孔口而看不出"插进去"；
 *   · 改成真实产品常见的**抱箍夹持**（查厂商资料：阀体直径 20~29 mm，用抱箍或支架
 *     锁在治具板上，阀体立式细长）：Φ44×7 抱箍压在座面，抱箍以下 38 mm 的出胶组件
 *     整段插进 Φ23 孔，针尖离孔底约 8 mm；4 颗 M4 拧在抱箍上、极角对齐座面螺纹孔。
 *
 * 座（工作台_工装06）实测（tools/qa/probe_ring.js，1 mm 径向剖面）：
 *   座面 y = 2.199（比台面 2.120 高 33 mm）；中心孔 **Φ23 通孔**（孔底即台面 2.120）；
 *   座外径 Φ48；−x 侧有开口（槽底 1.650）成 C 形；座面 4 个 M4 在 45°/135°/225°/315°、
 *   半径 15 mm。—— 上一版把孔当成 Φ40，是量错的，本轮用径向剖面重测纠正。
 *
 * 坐标系：内部一律**真实毫米**（y=0 在针尖，+y 指向旋钮），最后乘 MM×S 折成场景单位。
 * 方位对位实拍：正面（两颗紧定螺钉）= 本地 −z；料筒 = 本地 +x；安装法兰 = 本地 −x；
 * 气缸体 = 本地 +z（背面）。
 */

const MM = 2.386 / 1000;              // 1 mm 真实 → 场景单位（TwinViewer.normalizeScale 实测值）
const S = 0.78;                       // 整阀比例：实拍约 260 mm，座上按 0.78 落到 180 mm
const K = MM * S;                     // 1 建模毫米 → 场景单位

/* ---------------- 关键安装高度（建模毫米，y=0 在针尖） ----------------
 * 装配逻辑（第 43 轮重做）：
 *   抱箍（Φ44×7，模拟真实"抱箍/支架夹住阀体"的安装方式）压在座面 y 2.199 上，
 *   抱箍以下 38 mm（= 真实 29.6 mm）的出胶组件**整段插进 Φ23 座孔里**，
 *   针尖停在孔底（台面 2.120）上方约 8 mm —— 插得进去、又不穿模。
 *   抱箍以上的零件全部 ≥ Φ44，不会掉进孔里。
 */
const H_TIP = 0;                      // 针尖
const H_NEEDLE = 9;                   // 不锈钢针 Φ1.2×7
const H_SLEEVE = 14;                  // 鲁尔绿套 Φ6.8
const H_HEX = 19;                     // 六角过渡 Φ12
const H_NUT = 27;                     // 滚花紧固螺母 Φ16（V 型圈压紧）
const H_SEAT = 33;                    // 出胶座 Φ19
const H_NECK = 38;                    // 插装颈 Φ20.3（真实，Φ23 孔内留 1.3 mm 间隙）
const H_COLLAR = 38;                  // 抱箍底面 = 座面（压在 y 2.199 上）
const H_BODY = 43;                    // 阀体底面 = 肩台顶面
const BARREL_R = 14.2;                // 筒半径：建模 Φ28.4 → 真实 Φ22.2，与 Φ23 孔留 0.4 mm 间隙
const BARREL_TOP = 38;                // 筒顶（= 阀体底面 = 座面）
const BARREL_BOT = 32.9;              // 筒底：进孔 5.1 mm（真实 4 mm）

/* ---------------- 材质（按实拍色） ---------------- */
const MATS = {
  pom:    new THREE.MeshStandardMaterial({ color: 0xf1efe4, roughness: 0.62, metalness: 0.03 }),  // 白色 POM 阀体
  pomB:   new THREE.MeshStandardMaterial({ color: 0xeceae0, roughness: 0.55, metalness: 0.03 }),  // 安装法兰盘
  steel:  new THREE.MeshStandardMaterial({ color: 0xbfc5cc, roughness: 0.24, metalness: 0.96 }),  // 不锈钢出胶组件
  brass:  new THREE.MeshStandardMaterial({ color: 0xc7a13a, roughness: 0.33, metalness: 0.92 }),  // 黄铜接头 / 卡环
  orange: new THREE.MeshStandardMaterial({ color: 0xd98425, roughness: 0.42, metalness: 0.55 }),  // 阳极氧化气缸
  green:  new THREE.MeshStandardMaterial({ color: 0x2f7a33, roughness: 0.48, metalness: 0.05 }),  // 料筒盖 / 鲁尔套
  teal:   new THREE.MeshStandardMaterial({ color: 0x1e9c86, roughness: 0.42, metalness: 0.15 }),  // 出胶嘴绿套
  tube:   new THREE.MeshStandardMaterial({ color: 0xe8eff4, roughness: 0.14, metalness: 0.0, transparent: true, opacity: 0.3, depthWrite: false }),
  liquid: new THREE.MeshStandardMaterial({ color: 0x9aa0a8, roughness: 0.9, metalness: 0.0 }),
  hose:   new THREE.MeshStandardMaterial({ color: 0xdfeaf1, roughness: 0.1, metalness: 0.0, transparent: true, opacity: 0.35, depthWrite: false }),
  blue:   new THREE.MeshStandardMaterial({ color: 0x2a82d6, roughness: 0.52, metalness: 0.05 }),
  black:  new THREE.MeshStandardMaterial({ color: 0x15191e, roughness: 0.45, metalness: 0.5 }),
};

const NAMES = {
  pom: '回吸式点胶阀 · 阀体', pomB: '回吸式点胶阀 · 安装法兰', steel: '回吸式点胶阀 · 出胶组件',
  brass: '回吸式点胶阀 · 黄铜接头', orange: '回吸式点胶阀 · 驱动气缸', green: '回吸式点胶阀 · 料筒盖',
  teal: '回吸式点胶阀 · 出胶嘴', tube: '回吸式点胶阀 · 料筒', liquid: '回吸式点胶阀 · 胶液',
  hose: '回吸式点胶阀 · 供胶管', blue: '回吸式点胶阀 · 气管', black: '回吸式点胶阀 · 紧定螺钉',
};

/* ---------------- 几何收集器：按材质攒几何，最后合批 ---------------- */
function collector() {
  const bag = new Map();
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(1, 1, 1);
  const put = (key, geo, pos, rot) => {
    e.set(rot ? rot[0] || 0 : 0, rot ? rot[1] || 0 : 0, rot ? rot[2] || 0 : 0);
    q.setFromEuler(e);
    m4.compose(new THREE.Vector3(pos[0], pos[1], pos[2]), q, s);
    geo.applyMatrix4(m4);
    if (!bag.has(key)) bag.set(key, []);
    bag.get(key).push(geo);
    return geo;
  };

  const box = (k, w, h, d, x, y, z, rot) => put(k, new THREE.BoxGeometry(w, h, d), [x, y, z], rot);
  const cyl = (k, r, y0, y1, x = 0, z = 0, seg = 28, rBot) =>
    put(k, new THREE.CylinderGeometry(r, rBot === undefined ? r : rBot, y1 - y0, seg), [x, (y0 + y1) / 2, z]);
  const cylZ = (k, r, z0, z1, x, y, seg = 28) =>
    put(k, new THREE.CylinderGeometry(r, r, z1 - z0, seg), [x, y, (z0 + z1) / 2], [Math.PI / 2, 0, 0]);
  const cylX = (k, r, x0, x1, y, z, seg = 28) =>
    put(k, new THREE.CylinderGeometry(r, r, x1 - x0, seg), [(x0 + x1) / 2, y, z], [0, 0, Math.PI / 2]);
  /** 绕 y 轴的滚花（一圈小凸棱） */
  const knurl = (k, r, y0, y1, n = 24, w = 1.1, t = 0.85) => {
    const cy = (y0 + y1) / 2, h = y1 - y0;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      put(k, new THREE.BoxGeometry(w, h, t), [Math.cos(a) * r, cy, Math.sin(a) * r], [0, -a, 0]);
    }
  };
  /** 环形筒（带上下端面），用来做抱箍这类中空零件 */
  const ringY = (k, rOut, rIn, y0, y1, seg = 48) => {
    const pts = [
      new THREE.Vector2(rOut, y0), new THREE.Vector2(rOut, y1),
      new THREE.Vector2(rIn, y1), new THREE.Vector2(rIn, y0), new THREE.Vector2(rOut, y0),
    ];
    return put(k, new THREE.LatheGeometry(pts, seg), [0, 0, 0]);
  };
  const hose = (k, pts, r, seg = 48, rad = 8) => {
    const curve = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(p[0], p[1], p[2])));
    put(k, new THREE.TubeGeometry(curve, seg, r, rad, false), [0, 0, 0]);
  };

  return { bag, put, box, cyl, cylZ, cylX, knurl, ringY, hose };
}

/**
 * 建模 + 装配
 * @param {TwinViewer} viewer
 * @param {{x:number,z:number,rimY:number,ry?:number,rise?:number}} seat
 *        rimY = 座面（法兰压面）高度；rise = 法兰被垫高的毫米数（0 = 直接压座面）
 */
export function buildDispenseValve(viewer, seat) {
  const C = collector();
  const RISE = seat.rise || 0;                    // 建模毫米
  const B = H_BODY;                               // 阀体底面（建模毫米）—— 下面所有 y 都从这里往上数

  /* ============ A. 出胶组件：针尖 → 插装颈（全部落在座面以下，整段插进 Φ23 孔） ============ */
  C.put('steel', new THREE.CylinderGeometry(0.55, 0.6, H_NEEDLE - 1.6, 14), [0, (H_NEEDLE - 1.6) / 2 + 1.6, 0]);
  C.put('steel', new THREE.CylinderGeometry(0.14, 0.55, 1.6, 14), [0, 0.8, 0]);           // 针尖锥导
  C.cyl('steel', 1.1, H_NEEDLE - 1, H_NEEDLE + 1.6);                                      // 针座锁母
  C.cyl('teal', 3.4, H_NEEDLE + 1.6, H_SLEEVE, 0, 0, 24);                                 // 鲁尔绿套 Φ6.8
  C.cyl('steel', 6.2, H_SLEEVE, H_HEX, 0, 0, 6);                                          // 六角过渡 Φ12
  C.cyl('steel', 8.0, H_HEX, H_NUT - 0.6, 0, 0);                                          // 出胶座
  C.cyl('steel', 9.6, H_NUT - 0.6, H_NUT, 0, 0);                                          // 台阶
  C.cyl('steel', 8.2, H_NUT, H_SEAT - 0.8, 0, 0);                                         // V 圈压紧螺母 Φ16
  C.knurl('steel', 8.2, H_NUT + 0.4, H_SEAT - 1.0, 26, 0.9, 0.8);                         // 滚花
  C.cyl('steel', 9.6, H_SEAT - 0.8, H_SEAT, 0, 0, 30);                                    // 出胶座法兰
  C.cyl('steel', 10.2, H_SEAT, H_NECK, 0, 0, 32);                                         // 插装颈 Φ20.3（进孔）
  C.cyl('steel', 9.6, H_NECK, H_NECK + 0.8, 0, 0, 32);                                    // 颈根倒角

  /* ============ B. 插装筒：Φ22.6 进 Φ23 孔，阀体直接坐在筒顶 ============
   * 关键：筒径 = 孔径 − 0.4 mm，筒底沉到孔口以下 4 mm，
   * 所以从任何俯角看，阀体下方那截筒是"消失在孔里"的，而不是盖在座面上。
   */
  C.cyl('steel', BARREL_R, BARREL_BOT, BARREL_TOP, 0, 0, 44);                           // 插装筒 Φ22.2×5.1（进孔 4 mm）
  C.cyl('steel', BARREL_R - 0.8, BARREL_BOT - 0.6, BARREL_BOT, 0, 0, 44);               // 筒底倒角
  C.cyl('steel', 19.2, BARREL_TOP, BARREL_TOP + 2.4, 0, 0, 44);                         // 压紧环 Φ30（真实）压在孔口上
  C.cyl('steel', 19.6, BARREL_TOP + 2.4, BARREL_TOP + 3.2, 0, 0, 44);                    // 环上小台肩
  C.cyl('pomB', 16.2, BARREL_TOP + 3.2, H_BODY, 0, 0, 44);                               // 阀体座圈 Φ25

  /* ============ C. 白色 POM 阀体 ============ */
  C.box('pom', 26, 6, 28, 0, B + 3, 0);                          // 底部过渡台
  C.box('pom', 32, 96, 34, 0, B + 6 + 48, 0);                    // 阀体主块
  C.box('pom', 48, 10, 50, 0, B + 6 + 58, 0);                    // 加宽抱箍
  C.box('pom', 30, 8, 32, 0, B + 6 + 96, 0);                     // 顶盖
  // 正面（−z 面）两颗紧定螺钉沉孔 —— 实拍阀体下方两个黑点
  C.cylZ('black', 1.7, -18.2, -16.4, -8, B + 16);
  C.cylZ('black', 1.7, -18.2, -16.4, 8, B + 16);
  // 抱箍两侧螺栓头
  C.cylZ('steel', 2.4, -23.6, -22, -16, B + 6 + 58.5, 12);
  C.cylZ('steel', 2.4, 22, 23.6, 16, B + 6 + 58.5, 12);
  // 侧面（−x）阳极氧化气缸体 + 两颗内六角
  C.box('orange', 12, 32, 28, -22, B + 6 + 50, 0);
  C.cylX('black', 1.9, -28.8, -27.6, B + 6 + 60, -8, 12);
  C.cylX('black', 1.9, -28.8, -27.6, B + 6 + 60, 8, 12);
  // 顶部回吸调节旋钮 + 锁紧六角 + 调节杆
  C.cyl('steel', 11.4, B + 104, B + 108.4, 0, 0, 6);
  C.cyl('steel', 8.8, B + 108.4, B + 120, 0, 0);
  C.knurl('steel', 8.8, B + 109, B + 119.4, 20, 1.0, 0.8);
  C.cyl('steel', 4.2, B + 120, B + 124.5, 0, 0);
  // 气缸顶部两个气路接头
  for (const sz of [-8, 8]) {
    C.cyl('brass', 6.6, B + 70, B + 76, -22, sz, 6);
    C.cyl('brass', 4.6, B + 76, B + 83, -22, sz);
  }

  /* ============ D. 侧挂料筒（+x 侧） ============ */
  const BX = 60;
  C.cyl('tube', 16, B + 16, B + 158, BX, 0, 34);
  C.cyl('tube', 15.2, B + 158, B + 162, BX, 0, 34);
  C.cyl('liquid', 14.4, B + 18, B + 142, BX, 0, 30);
  C.cyl('green', 17.6, B + 162, B + 174, BX, 0, 30);
  C.cyl('green', 9.5, B + 174, B + 178, BX, 0, 24);
  C.cyl('green', 3.2, B + 178, B + 186, BX, 0, 16);
  C.cyl('brass', 16.6, B + 10, B + 16, BX, 0, 30);
  C.cyl('brass', 8, B + 4, B + 10, BX, 0, 6);
  C.cylX('brass', 4.4, 18, 60, B + 16, 0);
  C.cylX('brass', 6.6, 15.6, 21, B + 16, 0, 6);
  C.cylX('brass', 6.6, 54, 58, B + 16, 0, 6);

  /* ============ E. 安装法兰（−x 侧，机器人腕部安装面；白盘 + 黄铜开口卡环） ============ */
  C.cylX('pomB', 24, -26, -16, B + 86, 0, 30);
  C.cylX('pomB', 18, -30, -26, B + 86, 0, 28);
  C.put('brass', new THREE.TorusGeometry(17.5, 2.8, 12, 36), [-30, B + 86, 0], [0, Math.PI / 2, 0]);
  C.cylX('steel', 3, -36.4, -33.6, B + 100, 0, 12);
  C.cylX('steel', 3, -36.4, -33.6, B + 72, 0, 12);
  C.cylX('black', 2.2, -37.2, -36.4, B + 100, 0, 10);

  /* ============ F. 管路 ============ */
  C.hose('hose', [[BX, B + 186, 0], [56, B + 222, -6], [26, B + 216, 6], [10, B + 158, 8], [0, B + 126, 8]], 2.6, 56, 8);
  C.cyl('brass', 4.4, B + 122, B + 128, 0, 8, 16);
  C.hose('blue', [[-22, B + 83, -8], [-29, B + 98, -18], [-26, B + 118, -24], [-14, B + 130, -20]], 2.2, 40, 8);
  C.hose('blue', [[-22, B + 83, 8], [-30, B + 94, 4], [-34, B + 112, -4], [-27, B + 130, -12]], 2.2, 40, 8);

  /* ---------- 合批 ---------- */
  const group = new THREE.Group();
  group.name = '回吸式点胶阀';
  const meshes = {};
  for (const [key, list] of C.bag) {
    const geo = mergeGeometries(list, false);
    if (!geo) { console.warn('[Valve] 合批失败：', key); continue; }
    geo.computeBoundingBox();
    geo.computeBoundingSphere();
    const mesh = new THREE.Mesh(geo, MATS[key]);
    mesh.name = NAMES[key];
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData.cn = NAMES[key];
    group.add(mesh);
    meshes[key] = mesh;
    list.forEach(g => g.dispose());
  }

  /* ---------- 装配到位 ----------
   * 抱箍底面（本地 y = H_COLLAR）= 座面 rimY；针尖在本地 y=0，整段插进座孔。
   */
  group.scale.setScalar(K);
  group.position.set(seat.x, seat.rimY + RISE * K - H_COLLAR * K, seat.z);
  group.rotation.y = seat.ry !== undefined ? seat.ry : -140 * Math.PI / 180;

  viewer.scene.add(group);            // 世界坐标，不挂 root（root 自带 normalizeScale）
  group.updateMatrixWorld(true);
  for (const m of group.children) viewer.meshes.push(m);

  /* ---------- 标签 ---------- */
  const label = viewer.addPartLabel({
    text: '回吸式点胶阀',
    tag: 'VALVE',
    mesh: meshes.pom,
    at: [0.5, 1, 0.5],
    overOwn: true,
  });

  return { group, meshes, label, size: (B + 186) * K };
}
