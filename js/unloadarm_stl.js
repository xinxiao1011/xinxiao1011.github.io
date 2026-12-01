import * as THREE from 'three';
import { UNLOAD_MATS } from './unloadarm.js';

/**
 * 下料机械手（第 84 轮：改用「芯片」文件夹里的 STL 重建件）
 * ---------------------------------------------------------------------------
 * 用户第 84 轮要求：
 *   ① 把界面里原来那台（js/unloadarm.js 程序化建的）整组删掉；
 *   ② 在原位置导入 `芯片/下料机械手.STL`（1,594,884 B / 31,896 面）；
 *   ③ 装配在原位、挂回「下料机械手」标签。
 *
 * 数据链：
 *   STL（真实毫米，底角在原点）→ tools/stl2glb.py 按连通域拆成 15 件 →
 *   models/unload_arm_stl.glb（带 extras.cn 中文名，571 KB）。
 *   拆件的好处：立柱 / 横梁 / 滑台 / 气爪 / 两片白爪 / 螺钉各有名字和材质，
 *   部件树里能单独点选，标签也能挂到具体零件上。
 *
 * 为什么坐标能直接对上（关键验证）：
 *   STL 的立式滑台实测 22.6 × 121 × 54.3 —— 与原始 CAD 的「工作台_工装11」
 *   （22.6 × 121 × 54.1 本地 mm）逐毫米一致；两片爪指的 z 向包络 96.7 ——
 *   与「工作台_工装16」的 96.6 一致。说明这份 STL 和场景是同一套毫米制。
 *   底座底面 y=0、立柱轴线中心 (89.35, 55.55) 把这两项对到原点后：
 *     · 立柱落到世界 x 836.1~979.9 —— 旧模型立柱实测 836.4~979.6，逐毫米重合；
 *     · 柱脚底面正好压回导轨顶面 y=1697.9（不悬空）；
 *     · 两片爪的底面 y=144.5 → 世界 2042.6，与 工装16 的 2043.3 一致。
 *   三条独立约束同时成立，所以「原位」就是：**立柱轴线 ∩ 柱脚底面 = 旧原点**。
 *
 * 与旧模型的两处差别（本模块改不了，STL 就是这么建的，如实记录）：
 *   ① 柱脚只有 26 mm 高（旧模型 15+30+44 = 89，多一圈柱座与法兰），立柱同为 220，
 *      所以整机比旧的矮约 145 mm，柱顶横梁位置随之降低；
 *   ② 悬臂比旧的短：立柱轴线到滑台中心 103（旧 168），
 *      所以末端夹爪比旧位置靠里约 153 mm —— 但它的爪底高度仍与 工装16 一致。
 *   两片爪下方本来就是空台面（不夹任何工件），靠里一点不影响工艺流程。
 */

const K = 0.00238555;                                   // 1 mm → 场景单位（与 normalizeScale 一致）
const ORIGIN = { x: 0.908, y: 1.6979, z: 2.177 };       // 立柱轴线 ∩ 导轨顶面（= 旧模型原点）

/* STL → 本地 mm 的平移：
 * 立柱轴线中心 (89.35, 55.55) 对到 (0, 0)，柱脚底面 y=0 对到 y=0。
 * 三个数都是实测出来的（见文件头），不要随手改。 */
const FIT = { dx: -89.35, dy: 0, dz: -55.55 };

/* 拆件 id → 材质 / 中文名 */
const MAT_OF = {
  base: 'base', col: 'col', cap: 'cap', arm: 'arm', slide: 'slide',
  grip: 'grip', rail: 'rail', aluD: 'aluD', steel: 'steel', pla: 'pla', alu: 'alu',
};
const CN_OF = {
  base: '柱脚底板与法兰', col: '四槽型材立柱', cap: '柱顶安装板', arm: '悬臂横梁',
  slide: '立式滑台', grip: '平行气爪本体', rail: '导轨座', aluD: '滑台侧盖板',
  steel: '紧固螺钉', pla: '白色 L 形包夹指', alu: '本体',
};

/* 「下料夹爪」标签的锚点：包住两片白爪的空盒（不渲染、不参与拾取） */
const GRIP_BOX = { min: [219.4, 144.5, 0], max: [277.5, 184.5, 96.7] };

/* ============================ 常驻朝向（第 89 轮） ============================
 * 用户指令：把下料机械手「向后旋转 180°」，让白色 L 形包夹指的指向对着
 * 「传送带二」（工作台_台面09：x −1.314~0.517 / y 1.650~2.036 / z 2.072~2.282），
 * 并且**没有新指令就一直保持这个方位**。
 *
 * 为什么是绕 y 轴、以 group 原点为轴心：
 *   group 原点 = 立柱轴线 ∩ 柱脚底面（ORIGIN），正是这台设备的回转中心；
 *   柱脚底板 170×140 绕自身中心转 180° 与原位重合，所以转动后落地关系不变，
 *   只有悬臂 + 滑台 + 夹爪整组掉头，这正是「向后转」想要的机械效果。
 *
 * 实测（转前 → 转后，世界米）：
 *   夹爪包盒中心 (1.288, 2.090, 2.160) → (0.528, 2.090, 2.194)
 *   指向向量        (+0.380, −0.017) → (−0.380, +0.017)
 *   传送带二中心 x = −0.399，故转后指向与「立柱 → 带面中线」夹角 1.1°，
 *   即两片白爪正对带面，爪底 2.043 距带顶 2.036 仅 7 mm（悬在带面上方，不接触）。
 *
 * 这条朝向没有任何动画会覆盖：FlowAction 只驱动末端放置台的夹爪，
 * 全项目再无 other 处写 group.rotation。要再调时只改这个角度（度）。 */
const REST_YAW_DEG = 180;

/* ==================== 第 91 轮：横梁静态加长 + 气缸行程 ====================
 * 用户第 91 轮指出两处不对：
 *   ① 盒子要撞到「碰撞块最里端的方形区域」才停（旧版撞外沿就停，早了 220 mm）；
 *   ② 取盒时是**悬臂横梁伸长**，错了 —— 真实机构只有两根伸缩气缸上下动。
 *
 * BEAM_EXT_MM：第 116 轮起改叫「伸缩杆行程」（本地 mm）。盒子停在 z 1.5135 后，
 *   yaw 90° 的爪口中心要从 z 1.7975 挪到 z 1.5135，差 284 mm，折 118.8 本地 mm。
 *   **第 116 轮改成动态**：常驻 0（完全缩回），流程九取放时才伸到 118.8。
 *
 * CYL_REF_MM：气缸缩回量（本地 mm）。缩回后白爪抬到盒盖顶（2.1366）之上 25.3 mm，
 *   转臂、下探都不会扫到盒子；伸出 0 时爪底 2.0426 正好是夹取高度。
 */
const BEAM_EXT_MM = 118.8;
const CYL_REF_MM = 50;

/* ============ 第 116 轮：横梁末端改成「两根圆柱伸缩杆」（按实拍 1:1 重建）============
 * 实拍（用户 11-27 三张机台照片 + 顶视那张的 TR16×150 铭牌）：
 *   横梁是**双杆气缸的缸体**（顶面就是两个气口快插），末端伸出两根光亮圆柱活塞杆，
 *   杆的另一头锁在「立式滑台」的侧盖板上；通上气，杆把整组滑台/气爪往外推。
 *   原来孪生里那块矩形「伸长块」是第 91 轮的权宜做法，不是实机的零件。
 *
 * 尺寸全部从 STL 自身的端面实测反推（tools/qa/_scratch/round116/round116_ray.js，
 * 沿杆轴打射线，单位本地 mm）：
 *   悬臂横梁       x −89.3~73（上条 256~278、下条 246~256，下条前端面 65.3）
 *   柱顶安装板     一直铺到 x 82.6、占 y 256.5~276.5
 *                 → **杆只能走在 y < 256 的下带里**，否则会从柱顶板正面钻出来
 *   滑台侧盖板     内面 x = 82 → 杆末端就顶在这块板上
 *   横梁端面两颗 M6 在 z ±12、y 263.8~269.3 → 双杆缸的标准杆距 24，取 z ±12
 *   横梁下端面     65.3 → 导杆板贴在这里，x 65~71（6 厚）
 *
 * 杆长 160 的来历（两头都不能露）：
 *   伸到头：杆末端 = 82 + 118.8 = 200.8 → 杆尾 200.8 − 160 = 40.8，仍在横梁内（< 65.3）✓
 *   缩到底：杆尾 82 − 160 = −78，仍在横梁内（横梁尾端 −89.3）✓
 *   即：任何行程下杆尾都藏在横梁里，外面永远只看到「伸出来多少」。
 */
const ROD = {
  dia: 8, len: 160, y: 251, z: 12,
  xOut: 82,          // 杆末端（= 滑台侧盖板内面）
  plate: [65, 71],   // 导杆板 x 范围（固定件）
  nut: [76, 82],     // 杆端螺母 x 范围（随动件）
};

/* 活塞杆材质：光亮镀铬。本场景没有环境贴图，metalness 超过 0.35 会发黑，压到 0.33 */
const MAT_ROD = new THREE.MeshStandardMaterial({ color: 0xd9dde2, roughness: 0.16, metalness: 0.33 });

export function buildUnloadArmSTL(viewer, asset) {
  const group = new THREE.Group();
  group.name = '下料机械手';
  group.position.set(ORIGIN.x, ORIGIN.y, ORIGIN.z);
  group.scale.setScalar(K);
  // 常驻朝向：绕立柱轴线后转 180°，白色 L 形包夹指指向「传送带二」（见 REST_YAW_DEG）
  group.rotation.y = THREE.MathUtils.degToRad(REST_YAW_DEG);
  group.userData.restYawDeg = REST_YAW_DEG;

  asset.scene.updateMatrixWorld(true);

  const meshes = { col: null, pla: null };
  const seen = {};
  const picked = [];

  asset.scene.traverse(src => { if (src.isMesh) picked.push(src); });

  for (const src of picked) {
    /* GLTFLoader 会给重名节点自动加 `_1/_2`（createUniqueName），
     * 所以 unload_pla 第二片会变成 unload_pla_1 —— 取 id 时必须把后缀也削掉。 */
    const id = String(src.name || '').replace(/^unload_/, '').replace(/_\d+$/, '') || 'alu';
    const geo = src.geometry.clone();
    geo.applyMatrix4(src.matrixWorld);                  // GLB 内部变换烘进几何
    geo.translate(FIT.dx, FIT.dy, FIT.dz);              // 原位平移
    geo.computeBoundingBox();
    geo.computeBoundingSphere();

    const key = MAT_OF[id] || 'alu';
    const mat = UNLOAD_MATS[key] || UNLOAD_MATS.alu;
    const mesh = new THREE.Mesh(geo, mat);

    const n = (seen[id] = (seen[id] || 0) + 1);
    const cn = `${CN_OF[id] || '本体'}${id === 'pla' || id === 'steel' ? ' ' + n : ''}`;
    mesh.name = `下料机械手 · ${cn}`;
    mesh.userData.cn = mesh.name;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    viewer.meshes.push(mesh);

    if (id === 'col' && !meshes.col) meshes.col = mesh;
  }

  /* 「下料夹爪」的锚点盒：两片白爪 + 导轨座一起包住，标签挂在它上沿 */
  {
    const [x0, y0, z0] = GRIP_BOX.min, [x1, y1, z1] = GRIP_BOX.max;
    const g = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0);
    g.translate((x0 + x1) / 2 + FIT.dx, (y0 + y1) / 2 + FIT.dy, (z0 + z1) / 2 + FIT.dz);
    g.computeBoundingBox();
    const anchor = new THREE.Mesh(g, UNLOAD_MATS.pla);
    anchor.name = '下料机械手 · 末端夹爪（锚点）';
    anchor.visible = false;                             // 只做标签锚点，不进画面
    anchor.layers.disable(0);                           // 也不参与射线拾取
    group.add(anchor);
    meshes.pla = anchor;
  }

  if (!meshes.col) {                                    // 兜底：万一拆件命名变了，用第一个可见网格
    meshes.col = picked.length ? group.children[0] : null;
  }

  /* ============ 流程九：双杆伸缩 + 气缸升降 + 爪口开合（第 116 轮重做） ============
   * 第 91 轮那版是「把横梁一次性加长 118.8」的权宜做法（一块矩形伸长块），
   * 第 116 轮按实拍换成两根圆柱伸缩杆，且**改成动态**：常驻全缩，取放时才伸。
   *
   * 【气缸怎么动（竖向，第 91 轮沿用）】
   *   末端整组里，导轨座(174~182) / 平行气爪本体(159~191) / 白色 L 形包夹指(144.5~184.5)
   *   挂在立式滑台(182~303)下面，只能**上下**走：
   *     伸出 0     = STL 出厂姿态 = 爪底 2.0426 → 盒子坐在带面(2.0088)时的夹取高度
   *     缩回 50    = 爪底 2.1619，比盒盖顶(2.1366)高 25.3 mm → 转臂时不会扫到盒子；
   *                  此时白爪顶 234.5，横梁下沿 246，还留 11.5 mm，不会顶到横梁
   *
   * 【伸缩杆怎么动（横向，第 116 轮新增）】
   *   两根 Φ8 × 160 的杆锁在立式滑台侧盖板上，穿过横梁端面的导杆板滑进横梁内部
   *   （杆尾永远藏在梁里，见上方 ROD 常数注释），把整组末端往外推：
   *     0        = 全缩（常驻 / 待机）—— 杆只露出导杆板到侧盖板那 11 mm
   *     118.8    = 伸到取放位置 —— 露出的杆正好是实拍照片里那一段长度
   *
   * 末端组判定：几何中心 x > 80 的件（滑台 103 / 盖板 87 / 导轨座 104 / 气爪 122 /
   * 白爪 159 / 滑台螺钉 103 / 标签锚点 159）。横梁中心 −8、横梁固定螺钉 76 不动。
   */
  const rodCarrier = new THREE.Group();
  rodCarrier.name = '下料机械手 · 伸缩杆组';
  {
    const rodGeo = new THREE.CylinderGeometry(ROD.dia / 2, ROD.dia / 2, ROD.len, 20, 1, false);
    rodGeo.rotateZ(Math.PI / 2);                        // 轴 +y → ±x
    rodGeo.translate(ROD.xOut - ROD.len / 2, 0, 0);     // 末端落在 x = 82（侧盖板内面）
    const nutGeo = new THREE.CylinderGeometry(6.5, 6.5, ROD.nut[1] - ROD.nut[0], 6);
    nutGeo.rotateZ(Math.PI / 2);
    nutGeo.translate((ROD.nut[0] + ROD.nut[1]) / 2, 0, 0);
    for (const s of [1, -1]) {
      const rod = new THREE.Mesh(rodGeo, MAT_ROD);
      rod.name = `下料机械手 · 伸缩杆 ${s > 0 ? 1 : 2}`;
      rod.position.set(0, ROD.y, s * ROD.z);
      rod.castShadow = true; rod.receiveShadow = true;
      const nut = new THREE.Mesh(nutGeo, UNLOAD_MATS.steel);
      nut.name = `下料机械手 · 杆端螺母 ${s > 0 ? 1 : 2}`;
      nut.position.set(0, ROD.y, s * ROD.z);
      nut.castShadow = true;
      rod.userData.cn = rod.name;
      nut.userData.cn = nut.name;
      rodCarrier.add(rod, nut);
    }
    group.add(rodCarrier);

    // 导杆板：固定在横梁端面（不随伸缩走），把两根杆的进出口盖住
    const plate = new THREE.Mesh(
      new THREE.BoxGeometry(ROD.plate[1] - ROD.plate[0], 12, 55), UNLOAD_MATS.aluD);
    plate.name = '下料机械手 · 导杆板';
    plate.position.set((ROD.plate[0] + ROD.plate[1]) / 2, 250, 0);
    plate.castShadow = true; plate.receiveShadow = true;
    plate.userData.cn = plate.name;
    group.add(plate);
    // 杆 / 螺母 / 导杆板都只做视觉件：不进 viewer.meshes，部件树仍只有 STL 那 15 件
  }

  const endParts = [];
  const lowerParts = [];                                // 气缸带动的下半组
  const jawParts = [];
  for (const m of group.children) {
    if (m.isGroup || !m.geometry || !m.geometry.boundingBox) continue;
    const bb = m.geometry.boundingBox;
    if ((bb.min.x + bb.max.x) / 2 <= 80) continue;
    endParts.push(m);                                   // 位置由 setExt() 统一给（第 116 轮）
    // 跟着气缸走的：气爪本体 / 白爪 / 标签锚点（导轨座、滑台、盖板留在上面）
    if (/平行气爪|包夹指|锚点/.test(m.name)) lowerParts.push(m);
    if (/包夹指/.test(m.name)) jawParts.push({ m, sign: Math.sign((bb.min.z + bb.max.z) / 2) || 1 });
  }

  /* ============ 第 140 轮：把「竖向棱纹夹板」翻到横臂的内侧面 ============
   * 原 STL 里每片白爪 = 一块横臂（开合方向 71 mm 深）+ 一片挂在横臂**外侧**的竖向棱纹板：
   *     · 横臂内侧面停在 ±54.05 mm —— 正好压住 109.8 宽的盒身（0.85 mm 压量）；
   *     · 棱纹板的内侧面却在 ±95.5 mm —— 离盒壁 41 mm，画面上就是「两个爪子悬在盒子
   *       两边、根本没夹住」，用户第 140 轮指的就是这个。
   * 处理：把每片爪沿竖直轴做一次「开合方向镜像」（只翻 z，不动 x / y / 尺寸），
   *   棱纹板就从横臂外侧面换到内侧面，内侧面与横臂齐平 → 夹紧时棱纹板直接压在盒壁上。
   * 镜像会翻三角面绕向，所以随后统一反绕 + 重算法线，光照不会变。
   * 包围盒 / 开口标定（88.06 + 4.771×参数）完全不受影响。
   */
  for (const jp of jawParts) {
    const g = jp.m.geometry;
    const gb = g.boundingBox;
    const cz = (gb.min.z + gb.max.z) / 2;
    g.translate(0, 0, -cz);
    g.scale(1, 1, -1);
    g.translate(0, 0, cz);

    /* 反绕：把每个三角形的第 2、3 个顶点换位（索引/非索引都处理） */
    if (g.index) {
      const ia = g.index.array;
      for (let i = 0; i < ia.length; i += 3) { const t = ia[i + 1]; ia[i + 1] = ia[i + 2]; ia[i + 2] = t; }
      g.index.needsUpdate = true;
    } else {
      for (const name of Object.keys(g.attributes)) {
        const at = g.attributes[name];
        const n = at.itemSize, a = at.array;
        for (let i = 0; i + 2 < at.count; i += 3) {
          const p = i + 1, q = i + 2;
          for (let k = 0; k < n; k++) { const t = a[p * n + k]; a[p * n + k] = a[q * n + k]; a[q * n + k] = t; }
        }
        at.needsUpdate = true;
      }
    }
    g.computeVertexNormals();
    g.computeBoundingBox();
    g.computeBoundingSphere();
  }

  /**
   * 伸缩杆行程（本地 mm）：0 = 完全缩回（常驻 / 待机），BEAM_EXT_MM = 伸到取放位置。
   * 末端整组（滑台 + 盖板 + 导轨座 + 气爪 + 白爪 + 锚点）和两根杆一起沿 +x 平移；
   * 导杆板固定不动，所以看上去就是「杆从板里伸出来」。
   */
  const setExt = mm => {
    const x = Math.max(0, Math.min(BEAM_EXT_MM, mm || 0));
    for (const m of endParts) m.position.x = x;
    rodCarrier.position.x = x;
  };

  /**
   * 伸缩气缸行程（本地 mm）：**正数 = 向下伸出**，负数 = 向上缩回。
   * 0 就是 STL 出厂姿态（爪底 2.0426，正好是盒底贴带面时的夹取高度）。
   *
   * 为什么没有另建「活塞杆」模型：这份 STL 的出厂姿态就是**伸到头**的样子
   * （气爪顶面 191.2 已经插进导轨座/滑台里，没有露在外面的杆段），
   * 整个行程只能往上缩 —— 杆本来就藏在缸筒里，硬画一根反而会凭空多出零件。
   * 气缸的动作靠这一组（气爪本体 + 白爪 + 标签锚点）在两根缸筒之间上下滑移表达。
   */
  const setCyl = mm => {
    for (const m of lowerParts) m.position.y = -mm;
  };

  /** 两片白爪开合：每片沿本地 z 外移 mm。0 = 出厂间隙 36.9 mm（≈88 世界 mm）。 */
  const setJaw = mm => {
    for (const j of jawParts) j.m.position.z = j.sign * mm;
  };

  setCyl(-CYL_REF_MM);                                  // 常驻：气缸缩回，白爪抬到盒盖之上
  setExt(0);                                            // 常驻：伸缩杆全缩，不外露（第 116 轮）

  viewer.scene.add(group);                              // 世界坐标，不挂 root（root 自带 normalizeScale）
  group.updateMatrixWorld(true);

  return {
    group, meshes, source: 'stl', setCyl, setJaw, setExt, endParts, lowerParts, jawParts, rodCarrier,
    CYL_REF_MM, BEAM_EXT_MM, ROD,
  };
}
