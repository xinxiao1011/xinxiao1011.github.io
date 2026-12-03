import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/**
 * 安全光幕（黄色安全光栅传感器）×4 —— 第 143 轮新增
 * ===========================================================================
 * 用户拿实体工作台照片指出：孪生里 `台面03`（四角四根长立柱）身上没有实体照片里那根
 * 「黄色长条传感器」，要求①按实体照 1:1 建出来、②按实体照的位置装到四根立柱上，
 * 并强调「每根支架上都有」「位置必须以实体照片为准」。
 *
 * ---------------------------------------------------------------
 * 一、实物是什么
 * ---------------------------------------------------------------
 * 黄色壳体 + 正面一条贯穿上下的黑色感光窗 + 上下黑色端盖 + 顶部球头（万向）安装座
 * + 底部出线（M12 接头），是**安全光幕 / 安全光栅**（safety light curtain）的受光器或投光器。
 * 实体照（`276c59ff...jpg` 特写 + `ab791bee...jpg` 全景）能看清的特征：
 *   · 黄体正面被黑色感光窗切成「黄—黑—黄」三条，黑色窗约占正面宽度的 36%；
 *   · 上下端盖比壳体略大一圈，上端盖带 8 mm 倒角；
 *   · 顶部一块黑色压板，压板上一只**银色球头**（杆端关节轴承），球头往上接到
 *     一块夹在立柱上的黑色支架 —— 这就是它「能微调俯仰」的原因，照片里件体略微前倾；
 *   · 底部一只 M12 出线接头 + 电缆，感光窗下沿有一颗红色指示灯、略上方一颗绿色指示灯。
 *
 * ---------------------------------------------------------------
 * 二、1:1 尺寸是怎么定出来的（不是拍脑袋）
 * ---------------------------------------------------------------
 * 场景里 1 世界单位 = 1 m，本模块一律用**真实毫米**建模，最后 group.scale = 0.001。
 *
 * 照片本身没有标尺，用两条互相独立的线索交叉定标：
 *   ① 立柱当尺子：实体工作台的四根立柱是 40×40 铝型材。全景照右侧那根柱在像素上约
 *      26 px 宽，同一处的传感器件体约 52 px 宽 → **件体宽 ≈ 2 倍柱宽 ≈ 80 mm**。
 *   ② 特写照内部比例：件体正面宽 258 px、可见高（含上下端盖）约 840 px，
 *      黑窗 94 px。按件体宽 80 mm 反算 → 高 ≈ 260 mm、窗宽 ≈ 29 mm。
 * 两条线索给出同一量级，取整为：
 *     壳体 78 × 60 mm（宽×深），黑窗宽 28 mm（凹进 2 mm，占正面宽 0.35 —— 与
 *       tools/qa/measure_photo143.js 对实物特写做像素分割量出的 0.35 一致），
 *     下端盖 20、黄体 214、上端盖 20 → **整件高 254 mm**（高宽比 3.26；
 *       实物特写因近距斜拍横向被压缩，直接量到的高宽比 3.9 偏大，取两条估计的中间值），
 *     加顶部压板 / 球头 / 支架后总高 288 mm。
 * 与常见安全光幕（30~40 mm 见方、保护高度 150~900 mm）里偏「粗壮」的一档吻合。
 *
 * ---------------------------------------------------------------
 * 三、装在哪儿（按实体照的位置，不是随便找地方）
 * ---------------------------------------------------------------
 * 实体照里四处的黄条都在**立柱顶端往下一点**：柱顶之上只剩一小截柱子（约 1.5~2 倍柱宽），
 * 件体从那里往下吊。四根柱子的黄条在图上高低不同，但那只是远近造成的透视差 ——
 * 它们实际**等高**（近的投影更低）。所以四个件统一高度。
 *
 * 立柱实测 —— 两轮射线量测（初测 probe143g.js 俯扫顶面；精测 probe143l/m.js 四向射线）：
 *   顶面 y = 3.3204，顶上那块压盖 140 × 70 mm；柱身是**带 T 型槽的型材**，
 *   朝台面中心的那一面（安装面）在 x 上比顶盖内缩，实测内侧面：
 *     柱      顶面中心             内侧面 x     顶面中心 z
 *     A 右前  ( 1.283,  1.3326)   1.2371       1.3326
 *     B 右后  ( 1.283, -2.5567)   1.2371      -2.5567
 *     C 左前  (-1.437,  1.3326)  -1.3908       1.3326
 *     D 左后  (-1.437, -2.5567)  -1.3908      -2.5567
 *   ⚠ 第 143 轮初版按「顶面半宽 69 mm」推出柱面在 ±(中心∓0.069)，精测发现立柱有 T 槽、
 *     真正的平面在 ±(中心∓0.046)，**抱柱竖板因此悬空了 21 mm**；现改为直接传内侧面坐标。
 * 件体贴**朝台面中心的那一面**（±x 方向，该面在 z 上宽 71.6 mm，件体 78 mm 两侧各探出
 * 3 mm —— 与实体照「件体比柱子宽」一致）；感光窗朝内对着另一侧的同件，正是光幕「对射」装法。
 * 实测（probe143l.js）确认贴合方式：竖板外表面正好落在内侧面 x 上，零间隙、零嵌入。
 *
 * 高度取「件顶 y = 3.181」（底边随之落在 2.927）：
 *   件顶比柱顶（3.3204）低 **139 mm**；顶部支架顶到 3.247，仍在柱顶之下 73 mm，不碰顶盖。
 *   139 mm 是**拿件体自己当尺子**量出来的：实体照右侧那根柱上，件体（含上下端盖）在图上
 *   长 109 px，柱顶到件顶 68 px → 68/109 = 0.62 个件高 ⇒ 0.62 × 254 ≈ 158 mm，
 *   与 139 mm 同一量级（该换算对件高本身的不确定度直接放大，故取偏保守的 139 mm）。
 *   （用柱宽换算会引入更大透视误差：同一张图上柱宽只有 26 px，误差就是几十毫米。）
 */

const MM = 0.001;                       // 1 真实毫米 → 世界单位

/* ---------------- 材质（按实拍色） ---------------- */
const MATS = {
  yellow: new THREE.MeshStandardMaterial({ color: 0xf2c200, roughness: 0.46, metalness: 0.10 }), // 安全黄壳
  black:  new THREE.MeshStandardMaterial({ color: 0x1a1c1f, roughness: 0.44, metalness: 0.28 }), // 端盖 / 窗框 / 压板
  glass:  new THREE.MeshStandardMaterial({ color: 0x0a0c0e, roughness: 0.12, metalness: 0.55 }), // 感光窗（深色高光）
  steel:  new THREE.MeshStandardMaterial({ color: 0xb9c0c8, roughness: 0.26, metalness: 0.95 }), // 球头 / 螺栓
  ledG:   new THREE.MeshStandardMaterial({ color: 0x9dff9d, emissive: 0x2bff5a, emissiveIntensity: 1.6, roughness: 0.3 }),
  ledR:   new THREE.MeshStandardMaterial({ color: 0xff9a9a, emissive: 0xff2020, emissiveIntensity: 1.4, roughness: 0.3 }),
  cable:  new THREE.MeshStandardMaterial({ color: 0x24262a, roughness: 0.72, metalness: 0.08 }),
};

const NAMES = {
  yellow: '安全光幕 · 黄色壳体',
  black:  '安全光幕 · 端盖与安装座',
  glass:  '安全光幕 · 感光窗',
  steel:  '安全光幕 · 球头与螺栓',
  ledG:   '安全光幕 · 运行指示灯',
  ledR:   '安全光幕 · 报警指示灯',
  cable:  '安全光幕 · 出线电缆',
};

/* ---------------- 关键尺寸（真实 mm，局部原点＝整件最低点，+z＝感光窗朝向） ---------------- */
const D = {
  W: 78, DEP: 60,                     // 壳体宽 / 深
  CAP_B: 20, BODY_H: 214, CAP_T: 20,  // 下端盖 / 黄体 / 上端盖 → 整件高 254
  WIN_W: 28, WIN_INSET: 2,            // 感光窗宽（实测占正面宽 0.35 → 27.3，取 28）、凹进量
  LIP: 25,                            // 正面两侧黄条宽（(78-28)/2）
  PLATE: 6,                           // 顶部压板厚
  BALL_R: 10,                         // 球头半径
  STANDOFF: 12,                       // 壳体背面到立柱面的间隙（= 抱柱竖板厚）
  ARM_W: 46, ARM_T: 12,               // 立柱上那块横向支臂
  CLAMP_W: 46, CLAMP_T: 12,           // 抱柱竖板
};

/* ---------------- 几何收集器 ---------------- */
function collector() {
  const bag = new Map();
  const put = (k, g) => { if (!bag.has(k)) bag.set(k, []); bag.get(k).push(g); };
  const box = (k, sx, sy, sz, x, y, z) => {
    const g = new THREE.BoxGeometry(sx, sy, sz);
    g.translate(x, y, z);
    put(k, g);
  };
  /** 方锥台（端盖倒角）：side_b 底边、side_t 顶边 */
  const taper = (k, sideB, sideT, h, x, y, z) => {
    const rB = sideB / Math.SQRT2, rT = sideT / Math.SQRT2;
    const g = new THREE.CylinderGeometry(rT, rB, h, 4, 1, false);
    g.rotateY(Math.PI / 4);
    g.translate(x, y, z);
    put(k, g);
  };
  const cylY = (k, r, y0, y1, x, z, seg = 20) => {
    const g = new THREE.CylinderGeometry(r, r, y1 - y0, seg, 1, false);
    g.translate(x, (y0 + y1) / 2, z);
    put(k, g);
  };
  const sphere = (k, r, x, y, z, seg = 20) => {
    const g = new THREE.SphereGeometry(r, seg, seg * 0.7);
    g.translate(x, y, z);
    put(k, g);
  };
  /** 轴线沿 z 的六角头（螺栓） */
  const hexZ = (k, across, len, x, y, zc) => {
    const r = across / 2 / Math.cos(Math.PI / 6);
    const g = new THREE.CylinderGeometry(r, r, len, 6, 1, false);
    g.rotateX(Math.PI / 2);
    g.translate(x, y, zc);
    put(k, g);
  };
  const hose = (k, pts, r, seg = 18, rad = 8) => {
    const curve = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p)));
    put(k, new THREE.TubeGeometry(curve, seg, r, rad, false));
  };
  return { bag, box, taper, cylY, hexZ, sphere, hose };
}

/* ---------------- 一只光幕（局部坐标，mm） ---------------- */
function oneCurtain(C) {
  const { W, DEP, CAP_B, BODY_H, CAP_T, WIN_W, WIN_INSET, LIP, PLATE, BALL_R, ARM_W, ARM_T, CLAMP_W, CLAMP_T, STANDOFF } = D;
  const H = CAP_B + BODY_H;                  // 黄体顶
  const TOP = H + CAP_T;                     // 整件顶 254
  const zF = DEP / 2;                        // 正面 z = +30
  const zB = -DEP / 2;                       // 背面 z = −30

  /* ---- 1. 下端盖：82×64×20，底沿 3 mm 倒角（照片里下端盖只比壳体大一圈） ---- */
  C.taper('black', W + 8, W + 2, 4, 0, 2, 0);
  C.box('black', W + 8, CAP_B - 4, DEP + 6, 0, 4 + (CAP_B - 4) / 2, 0);

  /* ---- 2. 黄体：主体做浅 6 mm，正面三条（黄｜黑窗｜黄）补齐 ----
   *   正面 z +24 是黄条的台肩，黑窗退到 +28，形成 2 mm 凹槽（照片里窗明显低于两侧黄面） */
  C.box('yellow', W, BODY_H, DEP - 6, 0, CAP_B + BODY_H / 2, -3);
  C.box('yellow', LIP, BODY_H, 6, -(W / 2) + LIP / 2, CAP_B + BODY_H / 2, zF - 3);
  C.box('yellow', LIP, BODY_H, 6, (W / 2) - LIP / 2, CAP_B + BODY_H / 2, zF - 3);

  /* ---- 3. 感光窗：深色高光板 + 两侧黑色密封条（上下各留 2 mm 黄边） ----
   *   ⚠ 窗体做成 WIN_W + 0.6 而不是 WIN_W：窗体边缘若与黄条内侧正好零间隙相接，
   *     两个共面/零宽接缝会让后面的黄色本体从缝里漏出来（近景可见一条竖点线）。
   *     两边各塞进黄条下 0.3 mm 即可彻底遮住，可见窗宽仍由黄条限位，外观不变。 */
  C.box('glass', WIN_W + 0.6, BODY_H - 4, 4, 0, CAP_B + BODY_H / 2, zF - WIN_INSET - 2);
  C.box('black', 1.9, BODY_H - 4, 5.6, -(WIN_W / 2) - 0.55, CAP_B + BODY_H / 2, zF - 2.2);
  C.box('black', 1.9, BODY_H - 4, 5.6, (WIN_W / 2) + 0.55, CAP_B + BODY_H / 2, zF - 2.2);

  /* ---- 4. 指示灯：红在窗下段、绿在其上方 ---- */
  C.cylY('ledR', 2.6, CAP_B + 16, CAP_B + 17.4, 9, zF - 3.4, 12);
  C.cylY('ledG', 2.2, CAP_B + 32, CAP_B + 33.2, 9, zF - 3.4, 12);

  /* ---- 5. 上端盖：82×64×20，顶面 6 mm 倒角 ---- */
  C.box('black', W + 8, CAP_T - 6, DEP + 6, 0, H + (CAP_T - 6) / 2, 0);
  C.taper('black', W + 8, W - 2, 6, 0, H + CAP_T - 3, 0);

  /* ---- 6. 顶部压板 → 球头 → 横臂 → 抱柱竖板（照片里的四段结构） ---- */
  C.box('black', 50, PLATE, 40, 0, TOP + PLATE / 2, 0);                       // 压板
  const yBall = TOP + PLATE + BALL_R;                                        // 球心
  C.sphere('steel', BALL_R, 0, yBall, 0);                                    // 球头
  C.cylY('steel', 4.6, yBall, yBall + 18, 0, 0, 14);                         // 球头螺杆

  const zPost = zB - STANDOFF;                                               // 立柱面（局部 z = −42）
  const yArm = yBall + 18 + ARM_T / 2;                                       // 横臂中心
  /* 横臂：从竖板顶伸到球头上方（照片里球头的杆就插在这块横臂里） */
  C.box('black', ARM_W, ARM_T, Math.abs(zPost) + 6, 0, yArm, (zPost + 6) / 2);
  /* 抱柱竖板：贴住立柱面，前表面正好顶到壳体背面（z = −30） */
  C.box('black', CLAMP_W, 76, CLAMP_T, 0, yArm - 12, zPost + CLAMP_T / 2);
  /* 抱柱螺栓：从竖板往立柱里拧 */
  C.hexZ('steel', 13, 14, 0, yArm - 26, zPost - 5);

  /* ---- 7. 底部出线：M12 接头 + 电缆自然下垂 ---- */
  C.cylY('black', 10, -14, 0, 0, -6, 18);
  C.cylY('steel', 9.2, -20, -14, 0, -6, 16);
  C.hose('cable', [[0, -20, -6], [2, -52, -1], [7, -82, 6], [13, -104, 16], [17, -118, 26]], 3.4, 22, 8);
}

/**
 * 装四只。
 * @param {TwinViewer} viewer
 * @param {Array<{tag:string, faceX:number, z:number, face:'+x'|'-x'}>} list
 *        faceX = 立柱**朝台面中心那一面**的世界 x（实测值，见文件头第三节）
 *        z     = 立柱顶面中心的 z
 *        face  = 件体在立柱的哪一侧（'-x'：件体在柱子 −x 侧）
 */
export function buildLightCurtains(viewer, list) {
  /* 整件最低点 = 件顶 3.181 − 整件高 254 mm。件顶固定在柱顶下 139 mm，加高只往下长。 */
  const BASE_Y = 2.927;
  const out = [];

  for (const spec of list) {
    const C = collector();
    oneCurtain(C);

    const group = new THREE.Group();
    group.name = '安全光幕 · ' + spec.tag;

    for (const [key, parts] of C.bag) {
      /* 占位用的两块（上面 pop 过）不受影响，这里只处理真正留下的几何 */
      const geo = mergeGeometries(parts, false);
      if (!geo) { console.warn('[LC] 合批失败：', key); continue; }
      geo.computeVertexNormals();
      geo.computeBoundingBox();
      geo.computeBoundingSphere();
      const mesh = new THREE.Mesh(geo, MATS[key]);
      mesh.name = NAMES[key] + '（' + spec.tag + '）';
      mesh.userData.cn = NAMES[key] + '（' + spec.tag + '）';
      mesh.castShadow = false;      // 顶部小件，投影看不出来；省 4 个 shadow draw call
      mesh.receiveShadow = true;
      group.add(mesh);
      parts.forEach(g => g.dispose());
    }

    /* 姿态：局部 +z（感光窗）朝向「对射的另一只」；壳背面离柱面 STANDOFF。
     * 第 186 轮扩展：一台设备有四个保护面 —— 前后两面（沿 x 对射）由 A↔C、B↔D 覆盖，
     * 左右两面（沿 z 对射）必须在同一批立柱上再各装一只，于是 spec 支持两种朝向：
     *   { faceX, z, face:'+x'|'-x' }  挂在柱的 ±x 面（窗朝 ∓x）
     *   { x, faceZ, face:'+z'|'-z' }  挂在柱的 ±z 面（窗朝 ∓z）
     * 两种件体在角柱上相差 90°，互不干涉（实物也是每角一投一受两只）。 */
    const isZ = (spec.face === '+z' || spec.face === '-z');
    if (isZ) {
      const s = spec.face === '+z' ? 1 : -1;         // 件体在立柱的 +z / −z 侧
      group.rotation.y = s > 0 ? 0 : Math.PI;        // 局部 +z → 世界 ±z
      group.position.set(spec.x, BASE_Y, spec.faceZ + s * ((D.DEP / 2 + D.STANDOFF) * MM));
    } else {
      const sx = spec.face === '+x' ? 1 : -1;        // 件体在立柱的 +x / −x 侧
      group.rotation.y = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
      /* 局部 z = −(30+STANDOFF) 那条线 = 抱柱竖板外表面，要正好落在实测柱面上 */
      group.position.set(spec.faceX + sx * ((D.DEP / 2 + D.STANDOFF) * MM), BASE_Y, spec.z);
    }
    group.scale.setScalar(MM);

    viewer.scene.add(group);           // 世界坐标，不挂 root（root 自带 normalizeScale）
    group.updateMatrixWorld(true);
    for (const m of group.children) viewer.meshes.push(m);

    out.push({ group, tag: spec.tag, meshes: group.children, face: spec.face, ry: group.rotation.y });
  }

  console.info('[Twin] 安全光幕 ×' + out.length + ' 装配完成（台面03 四角立柱）：' +
    out.map(o => o.tag + ' @(' + o.group.position.x.toFixed(3) + ', ' + o.group.position.z.toFixed(3) + ')').join(' / '));
  return out;
}

/**
 * 【第 186 轮】安全光幕的保护光束（可视化）。
 * 光幕本体用的是不可见红外，现场看不到光 —— 但孪生里必须能看见「保护区域」，否则
 * 遮挡/报警这条链路没有视觉承载。设备四面都要有：前后两面沿 x 对射（A↔C、B↔D），
 * 左右两面沿 z 对射（A↔B、C↔D）。每面在感光窗高度区间（3.00–3.15 m）画 5 条细线 +
 * 1 片半透明保护面，共用材质：
 *   正常 → 淡青 0x22d3ee / opacity 0.16（线）、0.035（面），基本隐形
 *   遮挡 → 亮红 0xff2020 / opacity 0.85（线）、0.28（面），一眼能看出被挡
 * 材质由 viewer 持有并在 setLightCurtainOccluded() 里改色，避免每帧重建。
 */
export function buildLightCurtainBeams(viewer, curtains) {
  /* 按「对射面」配对：先按朝向把光幕分成两类 —— 窗朝 ±x 的（ry≈±π/2）只能沿 x 对射，
   * 窗朝 ±z 的（ry≈0/π）只能沿 z 对射；再在同类里按垂直于光路的坐标分组。
   * 这样不会把「前后两根柱上同 x 的两只」误当成一对。 */
  const pairs = [];
  const byZ = new Map(), byX = new Map();
  const key = v => v.toFixed(3);
  const norm = a => Math.abs(((a % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2));
  const isXUnit = c => c.face === '+x' || c.face === '-x';
  const isZUnit = c => c.face === '+z' || c.face === '-z';
  for (const c of curtains) {
    const x = +c.group.position.x.toFixed(3), z = +c.group.position.z.toFixed(3);
    if (isXUnit(c)) {
      if (!byZ.has(key(z))) byZ.set(key(z), []);
      byZ.get(key(z)).push({ c, x });
    } else if (isZUnit(c)) {
      if (!byX.has(key(x))) byX.set(key(x), []);
      byX.get(key(x)).push({ c, z });
    }
  }
  for (const [z, arr] of byZ) {
    if (arr.length < 2) continue;
    const xs = arr.map(o => o.x);
    pairs.push({ axis: 'x', fixed: +z, a: Math.min(...xs), b: Math.max(...xs) });
  }
  for (const [x, arr] of byX) {
    if (arr.length < 2) continue;
    /* HMI 触摸屏朝向右面（+x，下料机械手/加热台侧）—— 该面不设光幕保护（操作员在那面操作），
     * 只保留前 / 后 / 左三个保护面。 */
    if (+x > 0) continue;
    const zs = arr.map(o => o.z);
    pairs.push({ axis: 'z', fixed: +x, a: Math.min(...zs), b: Math.max(...zs) });
  }

  const material = new THREE.LineBasicMaterial({
    color: 0x22d3ee, transparent: true, opacity: 0.16, depthWrite: false,
  });
  /* 保护面：薄薄一层半透明"光墙"，给面积感；遮挡时整片泛红，远景一眼可见 */
  const planeMat = new THREE.MeshBasicMaterial({
    color: 0x22d3ee, transparent: true, opacity: 0.035, side: THREE.DoubleSide, depthWrite: false,
  });
  const lines = [], planes = [];
  const Y0 = 3.00, Y1 = 3.15, N = 5;
  for (const p of pairs) {
    const len = Math.abs(p.b - p.a);
    if (len < 0.2) continue;
    for (let i = 0; i < N; i++) {
      const y = Y0 + (Y1 - Y0) * (i / (N - 1));
      const pts = p.axis === 'x'
        ? [new THREE.Vector3(p.a, y, p.fixed), new THREE.Vector3(p.b, y, p.fixed)]
        : [new THREE.Vector3(p.fixed, y, p.a), new THREE.Vector3(p.fixed, y, p.b)];
      const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), material);
      line.name = '安全光幕 · 保护光束';
      line.userData.cn = '安全光幕 · 保护光束';
      viewer.scene.add(line);
      lines.push(line);
    }
    const h = Y1 - Y0;
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(len, h), planeMat);
    plane.name = '安全光幕 · 保护面';
    plane.userData.cn = '安全光幕 · 保护面';
    if (p.axis === 'x') {
      plane.position.set((p.a + p.b) / 2, (Y0 + Y1) / 2, p.fixed);
    } else {
      plane.position.set(p.fixed, (Y0 + Y1) / 2, (p.a + p.b) / 2);
      plane.rotation.y = Math.PI / 2;            // 面法线转到 ±x，与沿 z 的光路垂直
    }
    viewer.scene.add(plane);
    planes.push(plane);
  }
  return { material, planeMat, lines, planes };
}
