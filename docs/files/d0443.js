/**
 * 芯片散热器制程研究站 —— 站房外壳（第 145 轮）
 * ============================================================
 * 用户口径：
 *   「保持这个实验室框架不变，但是这种实验室肯定是需要放在房子里的，
 *     意思就是一个房子里面有一个这种实验室。请你继续通过代码生成，
 *     将含有这个实验室的外部房子建出来，房子的要求跟实验室一致，要有科技感，
 *     请你搜索网络上的有关于这种科技研究站的图片，运用代码生成的方式，帮我建出来。」
 *
 * 一、参考了什么（网络检索到的实际科研建筑做法）
 * ------------------------------------------------------------
 *   ① **米白色铝板幕墙 + 深色玻璃幕墙**，横向错落的线条取自电路板纹理
 *      —— 江苏展芯半导体测试中心（龙腾设计）；
 *   ② **科技晶体**：高纯度白铝板 + 浅灰金属幕墙 + 超白玻璃，模块化拼接、错落排列
 *      —— 广德众泰芯片产业园；
 *   ③ **竖向锥形铝肋**（tapered aluminum fins），肋在立面上渐变、把设备藏在后面
 *      —— Ragon Institute（Payette）/ 英国 EBI 实验楼（Abell Nepp）；
 *   ④ **抬高女儿墙遮挡屋顶机组**、屋顶光伏与设备集中布置
 *      —— 展芯测试中心「第五立面」做法；
 *   ⑤ **站房式科研站**：金属板包裹的封闭外壳 + 连续条形玻璃 + 屋顶导流/设备
 *      —— 南极 Bharati / Rothera 研究站（bof Architekten / Hugh Broughton）。
 *
 *   落到这栋房子上就是：**浅灰金属板 + 深色玻璃 + 竖向铝肋 + 电路板刻线 +
 *   抬高女儿墙 + 屋顶机组/光伏 + 站前广场与折线台地**。
 *
 * 二、体量为什么是 14.4 × 16.0 × 9.4 m
 * ------------------------------------------------------------
 * 实验室本体（js/labscene.js）内表面 7.80 × 10.50，层高 5.10，外皮到 8.05（含 0.25 挑檐）。
 * 站房把它整个包进来，四周留「环通」的检修/参观环廊：
 *     内净宽 13.88 − 7.80 = 6.08 → 两侧各 **3.04 m**
 *     内净深 15.48 − 10.50 = 4.98 → 前后各 **2.49 m**
 * 净高 8.40 − 5.10 = 3.30 m，正好做一条 5.55 m 高的**技术夹层走道**（爬梯上），
 * 从走道上能平视实验室吊顶上的 FFU 与风管 —— 这是洁净厂房真实的空间关系。
 * 比例上 14.4 : 16.0 : 9.4 接近 1 : 1.1 : 0.65，是「科研站」而不是「厂房」的体量。
 * 背后再接一座 8.4 × 4.4 × 5.2 的**动力附楼**（冷机/配电/特气），体量有了主次。
 *
 * 三、为什么外壳可以「剖开」（这是本轮最关键的技术决定）
 * ------------------------------------------------------------
 * 数字孪生的相机是 360° 绕的。外壳一旦砌死，默认机位（在室内）之外的任何视角
 * 都只能看到一堵墙，实验室彻底消失 —— 那就把第 144 轮做的东西全废了。
 *
 * 所以整栋房子按**建筑剖面模型**的做法组织：
 *   · 四个立面的墙板、以及墙上的门窗/雨棚/标识，各自成组（gXp/gXn/gZp/gZn）；
 *   · 相机走到某一面的**外侧**时，这一面整组隐藏 —— 于是你看到的是一张剖面，
 *     近处的墙被切掉，里面亮着的实验室完整露出来；
 *   · 相机在**远处**（离中心 > 26 m）时全部恢复 —— 那才是「一栋完整的房子」的英雄照；
 *   · 吊顶/屋面板在相机高于 9.30 m 时隐藏，俯视时是干净的平面。
 * 判定只有几行，跑在 requestAnimationFrame 里，不碰渲染循环。
 *
 * 四、不能影响实验室（第 142 轮起的交付底线）
 * ------------------------------------------------------------
 *   ① 外壳所有网格 **castShadow = false** —— 阴影贴图里没有这栋房子，
 *      实验室的受光、机械臂的自阴影与第 144 轮**逐像素一致**；
 *      落地的「接触阴影」不靠实时阴影，直接烘进站前广场的 canvas 贴图（见 §2 的 AO 带）。
 *   ② 室内只加 2 盏弱的点光（强度 10 / 距离 12），位置在环廊两端，
 *      只为把环廊地面从纯黑里拉出来，不到实验室墙面 2 m 以内。
 *   ③ 所有几何都在实验室外皮（x ±4.15 / z −5.50~5.50 / y ≤ 5.10）之外，
 *      环廊、夹层走道、柱子、管线一律不进入这台设备的包围盒。
 *
 * 五、性能
 * ------------------------------------------------------------
 * 全部静态几何按材质合批，约 20 个 draw call、1.6 万三角面（设备本体是 165 万）；
 * 贴图全部 canvas 现画（站前广场 2048²、两块标识 1600×520 / 900×290），零外部资源。
 *
 * 六、第 146 轮：屋顶站名塔（用户口径「给这个房子的顶楼加上一个名字」）
 * ------------------------------------------------------------
 *   名字取「芯片热管理创新研究院」（10 字，后缀"研究院"）——
 *   它比设备名"芯片散热器·制程研究站"高一级，是**这栋房子**的机构名；
 *   "热管理"正是这台设备的学科口径（散热器 = thermal management），
 *   字面 0.96 × 1.18 m（笔画实高 ≈ 0.91 m）、字距 1.24 m、字间净距 0.33 m，
 *   整排 12.4 m 落在 14.4 m 屋面宽度的 86%，是"楼顶字"惯用的比例
 *   （字高 ≈ 建筑高 1/8，字距 ≈ 1.05～1.15 倍字高）。
 *
 *   做法照国内科研楼楼顶发光字的通用构造（检索到的工艺交底）：
 *     混凝土墩台 → 主立柱（120 方管）→ 主横梁 → 内龙骨（上下两道横梁）
 *     → 字壳；后侧背拉杆抗风、屋面地锚。
 *     字壳只做"发光面 + 光晕片"两层：正面是字的形状（透明底，空白处能看穿
 *     到后面的横梁与立柱），背面看到的是骨架 —— 这是发光字真实的样子，
 *     而不是一整块黑灯箱。标识是全场最高点，故配避雷针与黄绿接地引下线；
 *     立柱旁配 IP65 电源箱、桥架、检修爬梯（规范要求"背后预留检修爬梯"）。
 *
 *   位置：前檐内侧 z≈6.9，字底 9.86 m —— 比女儿墙压顶（9.20）高 0.66 m。
 *   抬这么高是被取景逼出来的：相机在 11～13 m 高度俯视时，女儿墙压顶会
 *   投影到字的下半段（0.9 m 进深，投影上移约 0.2 m），字贴在墙顶就会被
 *   "削一刀"；抬到 0.66 m 后，街道视角（1.9 m 眼高）与俯视视角都不会
 *   被压顶切到，整排字完整浮在墙顶之上。
 *   整组挂在 BLD_屋面 组里，跟随"掀屋顶"逻辑一起隐藏，不会在俯视剖切时
 *   悬在天上。
 */

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/* ---------------- 尺寸（米，外墙外皮） ---------------- */
const BLD = {
  x0: -7.20, x1: 7.20,        // 左右外墙外皮 → 净宽 13.88
  z0: -8.00, z1: 8.00,        // 后墙外皮 / 前墙外皮 → 净深 15.48
  H: 8.40,                    // 墙板顶（檐口）
  T: 0.26,                    // 墙厚
  SLAB: 0.22,                 // 屋面板厚
  PAR: 0.58,                  // 女儿墙高（从板顶 8.62 到 9.20）
  PLINTH: 0.40,               // 基座高
};
const ANNEX = { x0: -7.20, x1: 1.20, z0: -12.40, z1: -8.00, H: 5.20 };  // 动力附楼
const SITE = 40;              // 站前广场 40 × 40
const SITE_Y = -0.03;         // 广场标高（实验室地坪在 −0.004，压在上面）

/* 屋顶站名（第 146 轮）：字距 1.26、字面 1.02 × 1.26，整排 12.6 m */
const SIGN = {
  chars: ['芯', '片', '热', '管', '理', '创', '新', '研', '究', '院'],
  latin: 'CHIP THERMAL MANAGEMENT INNOVATION INSTITUTE',
  cw: 1.02, ch: 1.26,        // 单字外廓（笔画实宽 ≈ 1.00、实高 ≈ 0.97）
  pitch: 1.26,               // 字距（中心距）→ 字间净距 0.26 m
  y0: 9.78,                  // 字底标高（女儿墙压顶 9.20，抬 0.58 脱开墙顶）
  zf: 7.70,                  // 字面所在 z（女儿墙内皮 7.76，几乎贴到前沿）
  zh: 7.675,                 // 光晕片
  rail: 7.50,                // 内龙骨（字底下一道横梁）
  beam: 7.44,                // 主横梁
  post: 7.30,                // 立柱 / 墩台
};

const CYAN = 0x76e4ff;
const CYAN_HEX = '#76e4ff';

/* ---------------- 材质 ---------------- */
const MB = {
  skin:  new THREE.MeshStandardMaterial({ color: 0xc6d1db, roughness: 0.46, metalness: 0.50 }),
  skin2: new THREE.MeshStandardMaterial({ color: 0x9dabb7, roughness: 0.38, metalness: 0.64 }),
  frame: new THREE.MeshStandardMaterial({ color: 0x2b3540, roughness: 0.42, metalness: 0.72 }),
  dark:  new THREE.MeshStandardMaterial({ color: 0x131b23, roughness: 0.74, metalness: 0.32 }),
  inner: new THREE.MeshStandardMaterial({ color: 0x1a242f, roughness: 0.88, metalness: 0.16 }),
  steel: new THREE.MeshStandardMaterial({ color: 0x919eac, roughness: 0.36, metalness: 0.86 }),
  conc:  new THREE.MeshStandardMaterial({ color: 0x343c44, roughness: 0.93, metalness: 0.06 }),
  plant: new THREE.MeshStandardMaterial({ color: 0x25303b, roughness: 0.72, metalness: 0.34 }),
  roof:  new THREE.MeshStandardMaterial({ color: 0x6d7883, roughness: 0.72, metalness: 0.38 }),
  soil:  new THREE.MeshStandardMaterial({ color: 0x1b2026, roughness: 1.00, metalness: 0.02 }),
  green: new THREE.MeshStandardMaterial({ color: 0x2b5640, roughness: 0.92, metalness: 0.02 }),
  pv:    new THREE.MeshStandardMaterial({ color: 0x0c1a2b, roughness: 0.24, metalness: 0.55 }),
  trace: new THREE.MeshStandardMaterial({ color: 0x2b4a5c, emissive: 0x0e3346, emissiveIntensity: 0.9, roughness: 0.40, metalness: 0.50 }),
  glass: new THREE.MeshPhysicalMaterial({
    color: 0x5f9fbb, transparent: true, opacity: 0.26, roughness: 0.05,
    metalness: 0.10, side: THREE.DoubleSide, depthWrite: false,
  }),
  glassD: new THREE.MeshPhysicalMaterial({
    color: 0x2a4f63, transparent: true, opacity: 0.40, roughness: 0.08,
    metalness: 0.15, side: THREE.DoubleSide, depthWrite: false,
  }),
  cyan:  new THREE.MeshBasicMaterial({ color: CYAN }),
  warm:  new THREE.MeshBasicMaterial({ color: 0xffffff }),
  red:   new THREE.MeshBasicMaterial({ color: 0xff4a3d }),
  neonG: new THREE.MeshBasicMaterial({ color: 0x39e08a }),
  amber: new THREE.MeshStandardMaterial({ color: 0xd08d2a, roughness: 0.66, metalness: 0.10 }),
  steel2: new THREE.MeshStandardMaterial({ color: 0x4a5a68, roughness: 0.62, metalness: 0.55 }),
  paintY: new THREE.MeshStandardMaterial({ color: 0xb08a3c, roughness: 0.85, metalness: 0.05 }),
  paintW: new THREE.MeshStandardMaterial({ color: 0x8f9ba8, roughness: 0.85, metalness: 0.05 }),
};

/* ---------------- 画布工具 ---------------- */
function cv(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}
function tex(c) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

/* ---------------- 合批器 ---------------- */
/* 注意：castShadow 一律 false —— 这栋房子不参与阴影贴图，
   实验室与机械臂的受光与「没有房子时」完全一致（见文件头 §4）。 */
function Bucket() {
  const bag = new Map();
  const api = {
    add(k, g) { if (!bag.has(k)) bag.set(k, []); bag.get(k).push(g); return api; },
    box(k, w, h, d, x, y, z, ry) {
      const g = new THREE.BoxGeometry(w, h, d);
      if (ry) g.rotateY(ry);
      g.translate(x, y, z);
      return api.add(k, g);
    },
    /* 单面板（法线朝 +z，ry 转向） */
    plane(k, w, h, x, y, z, ry) {
      const g = new THREE.PlaneGeometry(w, h);
      if (ry) g.rotateY(ry);
      g.translate(x, y, z);
      return api.add(k, g);
    },
    cyl(k, r1, r2, h, seg, x, y, z, axis) {
      const g = new THREE.CylinderGeometry(r1, r2, h, seg);
      if (axis === 'x') g.rotateZ(-Math.PI / 2);
      else if (axis === 'z') g.rotateX(Math.PI / 2);
      g.translate(x, y, z);
      return api.add(k, g);
    },
    flush(parent) {
      const out = [];
      for (const [k, list] of bag) {
        const g = list.length > 1 ? mergeGeometries(list, false) : list[0];
        if (!g) continue;
        const m = new THREE.Mesh(g, MB[k]);
        m.name = 'BLD_' + k;
        m.castShadow = false;
        m.receiveShadow = true;
        parent.add(m);
        out.push(m);
      }
      return out;
    },
  };
  return api;
}

/* ============================================================
 * ① 站前广场贴图：清水混凝土 + 分格缝 + 车道 + 折线台地铺装 + 建筑接触阴影
 * ============================================================ */
function siteTexture() {
  const N = 2048, P = N / SITE;
  const c = cv(N, N), g = c.getContext('2d');
  const X = v => (v + SITE / 2) * P;
  const Z = v => (v + SITE / 2) * P;

  g.fillStyle = '#2b3138';
  g.fillRect(0, 0, N, N);

  /* 骨料 */
  const r = rng(20261129);
  for (let i = 0; i < 30000; i++) {
    const px = r() * N, py = r() * N, s = 0.5 + r() * 1.9;
    g.fillStyle = r() < 0.5 ? 'rgba(255,255,255,0.030)' : 'rgba(0,0,0,0.045)';
    g.fillRect(px, py, s, s);
  }

  /* 6 m 分格缝 */
  g.strokeStyle = 'rgba(10,14,18,0.70)';
  g.lineWidth = 2;
  for (let v = -18; v <= 18; v += 6) {
    g.beginPath(); g.moveTo(X(v), 0); g.lineTo(X(v), N); g.stroke();
    g.beginPath(); g.moveTo(0, Z(v)); g.lineTo(N, Z(v)); g.stroke();
  }
  g.strokeStyle = 'rgba(10,14,18,0.30)';
  g.lineWidth = 1;
  for (let v = -18; v <= 18; v += 3) {
    g.beginPath(); g.moveTo(X(v), 0); g.lineTo(X(v), N); g.stroke();
    g.beginPath(); g.moveTo(0, Z(v)); g.lineTo(N, Z(v)); g.stroke();
  }

  /* 站前车道（z 13.5~17.5）：沥青 + 双白边 + 黄虚线 */
  g.fillStyle = '#23282e';
  g.fillRect(X(-20), Z(13.5), X(20) - X(-20), Z(17.5) - Z(13.5));
  g.fillStyle = 'rgba(220,225,230,0.55)';
  g.fillRect(X(-20), Z(13.7), X(20) - X(-20), 3);
  g.fillRect(X(-20), Z(17.3), X(20) - X(-20), 3);
  g.fillStyle = 'rgba(224,176,58,0.75)';
  for (let v = -19.4; v < 19.5; v += 3.6) {
    g.fillRect(X(v), Z(15.48), X(v + 1.9) - X(v), 3);
  }

  /* 车位（车道外侧） */
  g.fillStyle = 'rgba(220,228,235,0.42)';
  for (let i = 0; i < 4; i++) {
    const px = X(-15 + i * 3.0);
    g.fillRect(px, Z(17.6), 2, Z(20.4) - Z(17.6));
  }

  /* 站前广场铺装（入口前，折线台地元素：三块错位矩形） */
  const plaza = [[2.2, 8.2, 8.6, 13.4], [1.2, 9.4, 3.0, 12.0], [8.4, 9.0, 11.6, 11.8]];
  g.fillStyle = '#313942';
  for (const [a, b, d, e] of plaza) g.fillRect(X(a), Z(b), X(d) - X(a), Z(e) - Z(b));
  g.strokeStyle = 'rgba(150,200,220,0.10)';
  g.lineWidth = 2;
  for (const [a, b, d, e] of plaza) {
    for (let v = a + 1.2; v < d; v += 1.2) { g.beginPath(); g.moveTo(X(v), Z(b)); g.lineTo(X(v), Z(e)); g.stroke(); }
    for (let v = b + 1.2; v < e; v += 1.2) { g.beginPath(); g.moveTo(X(a), Z(v)); g.lineTo(X(d), Z(v)); g.stroke(); }
  }

  /* 场区安全通道线（黄色折线，呼应「电路板走线」） */
  g.strokeStyle = 'rgba(226,182,52,0.55)';
  g.lineWidth = 5;
  g.setLineDash([46, 30]);
  g.beginPath();
  g.moveTo(X(-18.4), Z(9.6)); g.lineTo(X(-9.0), Z(9.6)); g.lineTo(X(-9.0), Z(-1.0));
  g.stroke();
  g.setLineDash([]);

  /* 建筑接触阴影（AO 带）：不做实时阴影，直接烘进贴图 */
  const foot = [
    [BLD.x0, BLD.z0, BLD.x1, BLD.z1],
    [ANNEX.x0, ANNEX.z0, ANNEX.x1, ANNEX.z1],
  ];
  for (let pass = 0; pass < 12; pass++) {
    const grow = 3.6 - pass * 0.30;
    g.fillStyle = 'rgba(0,0,0,0.065)';
    for (const [a, b, d, e] of foot) {
      g.fillRect(X(a - grow), Z(b - grow), X(d + grow) - X(a - grow), Z(e + grow) - Z(b - grow));
    }
  }
  g.fillStyle = 'rgba(0,0,0,0.52)';
  for (const [a, b, d, e] of foot) {
    g.fillRect(X(a), Z(b), X(d) - X(a), Z(e) - Z(b));
  }

  /* 夜间灯池（烘进贴图：不引入额外光源，也不影响实验室受光） */
  const pool = (px, pz, r, col) => {
    const gd = g.createRadialGradient(X(px), Z(pz), 0, X(px), Z(pz), r * P);
    gd.addColorStop(0, col); gd.addColorStop(0.55, col.replace(/[0-9.]+\)$/, '0.085)'));
    gd.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gd;
    g.beginPath(); g.arc(X(px), Z(pz), r * P, 0, Math.PI * 2); g.fill();
  };
  for (const [px, pz] of [[-10.6, 11.0], [11.2, 11.0], [-10.6, -9.0], [11.2, -9.0]]) {
    pool(px, pz, 8.0, 'rgba(184,218,255,0.30)');
  }
  pool(5.15, 9.60, 7.0, 'rgba(255,238,212,0.28)');
  pool(5.15, 8.40, 3.6, 'rgba(255,246,228,0.34)');

  /* 地面标识 */
  g.save();
  g.translate(X(5.4), Z(11.2));
  g.fillStyle = 'rgba(214,232,240,0.42)';
  g.font = '700 46px "Consolas","Microsoft YaHei",monospace';
  g.textAlign = 'center';
  g.fillText('UNIT A-01', 0, 0);
  g.font = '500 26px "Microsoft YaHei",sans-serif';
  g.fillStyle = 'rgba(214,232,240,0.26)';
  g.fillText('芯片散热器制程研究站', 0, 40);
  g.restore();

  /* 卸货区划线（西侧） */
  g.strokeStyle = 'rgba(226,182,52,0.35)';
  g.lineWidth = 4;
  g.strokeRect(X(-17.2), Z(-6.4), X(-9.4) - X(-17.2), Z(1.2) - Z(-6.4));
  for (let i = 0; i < 6; i++) {
    g.beginPath();
    g.moveTo(X(-17.2 + i * 1.3), Z(-6.4));
    g.lineTo(X(-16.0 + i * 1.3), Z(-5.1));
    g.stroke();
  }

  /* 边缘融进背景（避免广场像一块浮在空中的板） */
  const vg = 3.2 * P;
  const fade = (x0f, y0f, x1f, y1f, sx, sy, gx, gy) => {
    const gd = g.createLinearGradient(sx, sy, gx, gy);
    gd.addColorStop(0, '#0b1220');
    gd.addColorStop(1, 'rgba(11,18,32,0)');
    g.fillStyle = gd;
    g.fillRect(x0f, y0f, x1f - x0f, y1f - y0f);
  };
  fade(0, 0, N, vg, 0, 0, 0, vg);
  fade(0, N - vg, N, N, 0, N, 0, N - vg);
  fade(0, 0, vg, N, 0, 0, vg, 0);
  fade(N - vg, 0, N, N, N, 0, N - vg, 0);

  return tex(c);
}

/* 站名标识（正立面雨棚上方） */
function signTexture() {
  const c = cv(1600, 455), g = c.getContext('2d');
  g.fillStyle = '#0a1218';
  g.fillRect(0, 0, 1600, 455);
  g.strokeStyle = 'rgba(118,228,255,0.13)';
  g.lineWidth = 2;
  for (let i = 0; i < 1600; i += 40) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 455); g.stroke(); }
  for (let i = 0; i < 455; i += 40) { g.beginPath(); g.moveTo(0, i); g.lineTo(1600, i); g.stroke(); }

  /* 左侧竖向色条 + 站徽（四角方框 + 中心点，像芯片封装标记） */
  g.fillStyle = CYAN_HEX;
  g.fillRect(52, 58, 10, 338);
  g.strokeStyle = 'rgba(118,228,255,0.85)';
  g.lineWidth = 3;
  g.strokeRect(84, 176, 60, 60);
  g.fillStyle = CYAN_HEX;
  g.fillRect(104, 196, 20, 20);

  g.textBaseline = 'alphabetic';
  g.fillStyle = '#f2faff';
  g.font = '700 112px "Microsoft YaHei","Microsoft YaHei UI",sans-serif';
  g.fillText('芯片散热器 · 制程研究站', 172, 208);

  g.fillStyle = 'rgba(118,228,255,0.92)';
  g.font = '500 34px "Consolas","Microsoft YaHei",monospace';
  g.fillText('CHIP THERMAL PROCESSING RESEARCH STATION', 176, 262);

  g.fillStyle = 'rgba(150,190,210,0.38)';
  g.fillRect(176, 300, 1380, 2);

  g.fillStyle = 'rgba(186,218,234,0.62)';
  g.font = '500 28px "Consolas",monospace';
  g.fillText('UNIT A-01', 176, 356);
  g.fillStyle = 'rgba(118,228,255,0.78)';
  g.fillText('ISO CLASS 1000', 1236, 356);
  g.fillStyle = 'rgba(150,190,210,0.34)';
  g.fillText('BLDG A / LAB 05', 900, 356);
  return tex(c);
}

/* 转角刀旗（挑出墙面的竖牌） */
function bladeTexture() {
  const c = cv(900, 290), g = c.getContext('2d');
  g.fillStyle = '#0a1219';
  g.fillRect(0, 0, 900, 290);
  g.fillStyle = CYAN_HEX;
  g.fillRect(0, 0, 900, 6);
  g.fillStyle = '#eaf6ff';
  g.font = '700 86px "Microsoft YaHei",sans-serif';
  g.fillText('制程研究站', 40, 140);
  g.fillStyle = 'rgba(118,228,255,0.88)';
  g.font = '500 34px "Consolas",monospace';
  g.fillText('PROCESS RESEARCH  ·  BLDG A', 44, 200);
  g.fillStyle = 'rgba(160,200,220,0.30)';
  g.font = '500 28px "Consolas",monospace';
  g.fillText('LAB 05 / CLEAN ZONE', 44, 248);
  g.fillStyle = CYAN_HEX;
  g.fillRect(0, 284, 900, 6);
  return tex(c);
}

/* ============================================================
 * ② 立面构件
 * ============================================================ */

/* 竖向铝肋：宽 w、挑出 d、高 h，贴在 z 或 x 面上 */
function fins(B, key, axis, plane, from, to, y0, y1, step, w, d) {
  for (let p = from; p <= to + 1e-6; p += step) {
    if (axis === 'z') B.box(key, w, y1 - y0, d, p, (y0 + y1) / 2, plane + d / 2);
    else B.box(key, d, y1 - y0, w, plane + d / 2, (y0 + y1) / 2, p);
  }
}

/* 电路板刻线：一组错落长度的横向细线（参考实景里的 PCB 纹理） */
function traces(B, axis, plane, y, list, h = 0.025) {
  for (const [a, b] of list) {
    if (axis === 'z') B.box('trace', b - a, h, 0.03, (a + b) / 2, y, plane + 0.016);
    else B.box('trace', 0.03, h, b - a, plane + 0.016, y, (a + b) / 2);
  }
}

/* --- 立面通用参数（三段式：基座 / 中部 / 檐部）--- */
const BASE_TOP = 0.95;      // 基座收进带顶
const BROW_Y = 6.90;        // 檐部起始（深色带）
const FACE_T = BLD.T;

/* 立面柱：站在这一个立面的内侧，跟着这个立面一起剖掉 */
function faceColumns(B, axis, plane, from, to, step) {
  for (let p = from; p <= to + 1e-6; p += step) {
    if (axis === 'z') {
      B.box('steel', 0.30, BLD.H - 0.32, 0.30, p, (BLD.H - 0.32) / 2, plane);
      B.box('frame', 0.44, 0.05, 0.44, p, 0.025, plane);
      B.box('frame', 0.38, 0.10, 0.38, p, BLD.H - 0.36, plane);
    } else {
      B.box('steel', 0.30, BLD.H - 0.32, 0.30, plane, (BLD.H - 0.32) / 2, p);
      B.box('frame', 0.44, 0.05, 0.44, plane, 0.025, p);
      B.box('frame', 0.38, 0.10, 0.38, plane, BLD.H - 0.36, p);
    }
  }
}

/* 檐部：深色收头带（6.90→8.40），横向分缝 + 顶部灯线 */
function brow(B, mode, a0, a1, plane, depth) {
  if (mode === 'z') {
    B.box('dark', a1 - a0, BLD.H - BROW_Y, depth, (a0 + a1) / 2, (BROW_Y + BLD.H) / 2, plane);
    for (let y = BROW_Y + 0.45; y < BLD.H - 0.05; y += 0.45) {
      B.box('frame', a1 - a0, 0.012, depth + 0.01, (a0 + a1) / 2, y, plane);
    }
    for (let p2 = a0 + 1.15; p2 < a1; p2 += 1.15) {
      B.box('frame', 0.045, BLD.H - BROW_Y - 0.06, 0.03, p2, (BROW_Y + BLD.H) / 2, plane + depth / 2 + 0.012);
    }
  } else {
    B.box('dark', depth, BLD.H - BROW_Y, a1 - a0, plane, (BROW_Y + BLD.H) / 2, (a0 + a1) / 2);
    for (let y = BROW_Y + 0.45; y < BLD.H - 0.05; y += 0.45) {
      B.box('frame', depth + 0.01, 0.012, a1 - a0, plane, y, (a0 + a1) / 2);
    }
    for (let p2 = a0 + 1.15; p2 < a1; p2 += 1.15) {
      B.box('frame', 0.03, BLD.H - BROW_Y - 0.06, 0.045, plane + depth / 2 + 0.012, (BROW_Y + BLD.H) / 2, p2);
    }
  }
}

/* 内衬墙：贴在这个立面的内侧，跟着这个立面一起剖掉。
   玻璃段（正立面、右立面中段）不设内衬，否则会把幕墙挡成一块板。 */
function linerWall(B, face) {
  const xIn = BLD.x1 - BLD.T, zIn = BLD.z1 - BLD.T, H = BLD.H;
  const yH = H - 0.10, yMid = yH / 2;
  const w = (xIn + 0.10) * 2, d = (zIn + 0.10) * 2;

  const seamsZ = (zPlane) => {
    for (let y = 1.4; y < H - 0.2; y += 2.8) B.box('frame', w, 0.018, 0.02, 0, y, zPlane);
    B.box('cyan', w - 0.40, 0.030, 0.030, 0, 6.64, zPlane);
  };
  const seamsX = (xPlane) => {
    for (let y = 1.4; y < H - 0.2; y += 2.8) B.box('frame', 0.02, 0.018, d, xPlane, y, 0);
    B.box('cyan', 0.030, 0.030, d - 0.40, xPlane, 6.64, 0);
  };

  if (face === 'zneg') {
    B.plane('inner', w, yH, 0, yMid, -zIn + 0.02);
    seamsZ(-zIn + 0.03);
  } else if (face === 'xneg') {
    B.plane('inner', d, yH, -xIn + 0.02, yMid, 0, Math.PI / 2);
    seamsX(-xIn + 0.03);
  } else if (face === 'xpos') {
    /* 只在内衬 0~3.05 与 5.35~H 两段（中段是玻璃带，留空） */
    const h1 = 3.05, h2 = H - 5.35;
    B.plane('inner', d, h1, xIn - 0.02, h1 / 2, 0, -Math.PI / 2);
    B.plane('inner', d, h2, xIn - 0.02, 5.35 + h2 / 2, 0, -Math.PI / 2);
    for (let y = 1.4; y < H - 0.2; y += 2.8) {
      if (y > 3.00 && y < 5.40) continue;
      B.box('frame', 0.02, 0.018, d, xIn - 0.03, y, 0);
    }
    B.box('cyan', 0.030, 0.030, d - 0.40, xIn - 0.03, 6.64, 0);
  }
}

/* ============================================================
 * ③ 正立面（+z）：左段玻璃幕墙 + 右段铝板实墙 + 入口
 * ============================================================ */
function buildFront(B) {
  const Z = BLD.z1, T = BLD.T, CZ = Z - T / 2;      // Z=外皮，CZ=墙芯
  const x0 = BLD.x0, x1 = BLD.x1;
  const dx0 = 3.90, dx1 = 6.40, dh = 3.05;          // 门洞

  /* ---- 基座：混凝土 0~0.40（挑出）+ 深色收进 0.40~0.95 ---- */
  B.box('conc', dx0 - (x0 - 0.14), 0.40, T + 0.34, ((x0 - 0.14) + dx0) / 2, 0.20, CZ);
  B.box('conc', (x1 + 0.14) - dx1, 0.40, T + 0.34, (dx1 + x1 + 0.14) / 2, 0.20, CZ);
  B.box('conc', dx1 - dx0, 0.40, T + 0.34, (dx0 + dx1) / 2, 0.20, CZ);      // 门槛下（门厅地坪填实）
  B.box('dark', x1 - x0, BASE_TOP - 0.40, 0.16, 0, (0.40 + BASE_TOP) / 2, Z - 0.10);
  /* 基座顶的一条细灯带，把「基座」和「中部」切开 */
  B.box('cyan', x1 - x0 - 0.20, 0.055, 0.055, 0, BASE_TOP - 0.02, Z + 0.01);

  /* ---- 左段玻璃幕墙（x −7.20 ~ 1.00） ---- */
  const gx0 = -7.20, gx1 = 1.00, gw = gx1 - gx0;
  B.box('glass', gw, BROW_Y - BASE_TOP, 0.03, (gx0 + gx1) / 2, (BASE_TOP + BROW_Y) / 2, Z - 0.03);
  for (let x = gx0; x <= gx1 + 1e-6; x += 1.82) {
    B.box('frame', 0.10, BROW_Y - BASE_TOP, 0.22, x, (BASE_TOP + BROW_Y) / 2, Z - 0.03);
  }
  B.box('skin2', gw, 0.42, 0.16, (gx0 + gx1) / 2, 3.30, Z - 0.02);
  B.box('frame', gw, 0.05, 0.20, (gx0 + gx1) / 2, 3.09, Z - 0.02);
  B.box('frame', gw, 0.05, 0.20, (gx0 + gx1) / 2, 3.51, Z - 0.02);
  B.box('frame', gw, 0.16, 0.28, (gx0 + gx1) / 2, BROW_Y - 0.10, Z - 0.03);
  /* 竖向铝肋：与竖梃同位，0.30 挑出（1.82 间距，疏而深，不是"瓦楞板"） */
  for (let x = gx0; x <= gx1 + 1e-6; x += 1.82) {
    B.box('skin2', 0.14, BROW_Y - BASE_TOP, 0.30, x, (BASE_TOP + BROW_Y) / 2, Z + 0.15);
  }

  /* ---- 右段铝板实墙（x 1.00 ~ 7.20），中开 3.05 高门洞 ---- */
  const sx0 = 1.00, sx1 = 7.20;
  B.box('skin', dx0 - sx0, BROW_Y - BASE_TOP, T, (sx0 + dx0) / 2, (BASE_TOP + BROW_Y) / 2, CZ);
  B.box('skin', sx1 - dx1, BROW_Y - BASE_TOP, T, (dx1 + sx1) / 2, (BASE_TOP + BROW_Y) / 2, CZ);
  B.box('skin', dx1 - dx0, BROW_Y - dh, T, (dx0 + dx1) / 2, (dh + BROW_Y) / 2, CZ);
  /* 铝板横向分缝（0.9 m 一道） */
  for (let y = BASE_TOP + 0.9; y < BROW_Y - 0.1; y += 0.9) {
    B.box('frame', sx1 - sx0, 0.014, 0.02, (sx0 + sx1) / 2, y, Z + 0.006);
  }
  /* 竖向铝肋（1.15 间距，门洞处断开） */
  for (let x = sx0 + 0.20; x < sx1; x += 1.15) {
    const inDoor = x > dx0 - 0.10 && x < dx1 + 0.10;
    B.box('skin2', 0.12, BROW_Y - (inDoor ? dh : BASE_TOP), 0.26, x,
      inDoor ? (dh + BROW_Y) / 2 : (BASE_TOP + BROW_Y) / 2, Z + 0.13);
  }
  /* 电路板刻线（中部错落横线） */
  traces(B, 'z', Z + 0.10, 4.30, [[1.32, 3.40], [4.10, 5.10], [5.46, 6.98]]);
  traces(B, 'z', Z + 0.10, 4.52, [[1.32, 2.30], [4.72, 6.98]]);
  traces(B, 'z', Z + 0.10, 6.32, [[2.10, 5.90]]);

  /* ---- 入口（凹进 0.55 m 的门厅，地坪 0.40） ---- */
  const fy = BLD.PLINTH;
  B.box('dark', 0.12, dh - fy, 0.58, dx0, (fy + dh) / 2, Z - 0.29);
  B.box('dark', 0.12, dh - fy, 0.58, dx1, (fy + dh) / 2, Z - 0.29);
  B.box('dark', dx1 - dx0, 0.12, 0.58, (dx0 + dx1) / 2, dh - 0.06, Z - 0.29);
  B.box('conc', dx1 - dx0, 0.08, 0.58, (dx0 + dx1) / 2, fy - 0.04, Z - 0.29);
  B.box('glass', dx1 - dx0 - 0.24, dh - fy - 0.16, 0.03, (dx0 + dx1) / 2, (fy + dh) / 2 - 0.05, Z - 0.55);
  B.box('frame', 0.10, dh - fy - 0.10, 0.18, (dx0 + dx1) / 2, (fy + dh) / 2, Z - 0.55);
  B.box('frame', dx1 - dx0 - 0.24, 0.10, 0.18, (dx0 + dx1) / 2, 2.16, Z - 0.55);
  B.box('steel', 0.05, 1.60, 0.12, (dx0 + dx1) / 2 - 0.60, fy + 0.82, Z - 0.50);
  B.box('steel', 0.05, 1.60, 0.12, (dx0 + dx1) / 2 + 0.60, fy + 0.82, Z - 0.50);
  B.box('warm', 2.05, 0.05, 0.30, (dx0 + dx1) / 2, dh - 0.22, Z - 0.34);

  /* ---- 雨棚（挑 2.30 m，上白下深，两根拉杆） ---- */
  const cx = (dx0 + dx1) / 2;
  B.box('skin', 3.70, 0.30, 2.30, cx, 3.62, Z + 1.15);
  B.box('dark', 3.62, 0.06, 2.20, cx, 3.45, Z + 1.15);
  B.box('frame', 3.74, 0.10, 0.10, cx, 3.60, Z + 2.28);
  B.box('cyan', 3.40, 0.030, 0.030, cx, 3.455, Z + 2.31);
  B.box('warm', 2.50, 0.028, 0.14, cx, 3.435, Z + 0.95);
  for (const dx of [-1.46, 1.46]) {
    const a = new THREE.Vector3(cx + dx, 5.22, Z + 0.06);
    B.box('steel', 0.16, 0.16, 0.05, cx + dx, 5.22, Z + 0.05);   // 拉杆锚板
    const bb = new THREE.Vector3(cx + dx, 3.78, Z + 2.18);
    const len = a.distanceTo(bb);
    const g = new THREE.CylinderGeometry(0.019, 0.019, len, 6);
    const mid = a.clone().add(bb).multiplyScalar(0.5);
    const dir = bb.clone().sub(a).normalize();
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir));
    g.translate(mid.x, mid.y, mid.z);
    B.add('frame', g);
  }

  /* ---- 入口台阶（3 级，落到广场 ±0） ---- */
  for (let i = 0; i < 3; i++) {
    B.box('conc', 3.10, 0.14, 0.42, cx, 0.40 - 0.07 - i * 0.135, Z + 0.32 + i * 0.42);
  }

  /* ---- 站名标识（雨棚上方，背发光） ---- */
  B.box('frame', 3.74, 1.12, 0.06, cx, 5.86, Z + 0.13);
  B.box('cyan', 3.68, 1.06, 0.012, cx, 5.86, Z + 0.165);
  const sg = new THREE.Mesh(
    new THREE.PlaneGeometry(3.62, 1.00),
    new THREE.MeshBasicMaterial({ map: signTexture(), toneMapped: false })
  );
  sg.name = 'BLD_站名';
  sg.position.set(cx, 5.86, Z + 0.175);
  B.parent.add(sg);

  /* ---- 檐部 + 檐口灯线 ---- */
  brow(B, 'z', x0, x1, Z - 0.05, 0.10);
  B.box('cyan', x1 - x0 - 0.30, 0.055, 0.055, 0, BROW_Y + 0.02, Z + 0.02);
  B.box('cyan', x1 - x0 - 0.30, 0.040, 0.040, 0, BLD.H - 0.06, Z + 0.02);

  /* 入口两侧竖向灯槽（夜里把门框出来） */
  for (const lx of [dx0 - 0.14, dx1 + 0.14]) {
    B.box('cyan', 0.055, BROW_Y - BASE_TOP - 0.10, 0.055, lx, (BASE_TOP + BROW_Y) / 2, Z + 0.02);
  }

  /* 入口对讲 / 读卡器 */
  B.box('dark', 0.11, 0.22, 0.05, dx1 + 0.34, 1.34, Z + 0.05);
  B.box('neonG', 0.024, 0.024, 0.024, dx1 + 0.34, 1.40, Z + 0.08);

  /* 立面柱（跟着这一面剖） */
  faceColumns(B, 'z', Z - T - 0.17, -6.20, 3.10, 3.10);
  linerWall(B, 'zpos');
}

/* ============================================================
 * ④ 侧立面（+x）：铝板 + 中段玻璃带 + 转角刀旗
 * ============================================================ */
function buildRight(B) {
  const X = BLD.x1, T = BLD.T, CX = X - T / 2;
  const z0 = BLD.z0, z1 = BLD.z1;

  B.box('conc', T + 0.34, 0.40, z1 - z0 + 0.28, CX, 0.20, (z0 + z1) / 2);
  B.box('dark', 0.16, BASE_TOP - 0.40, z1 - z0, X - 0.10, (0.40 + BASE_TOP) / 2, 0);
  B.box('cyan', 0.055, 0.055, z1 - z0 - 0.20, X + 0.01, BASE_TOP - 0.02, 0);

  /* 0.95~3.10 铝板 */
  B.box('skin', T, 3.10 - BASE_TOP, z1 - z0, CX, (BASE_TOP + 3.10) / 2, 0);
  /* 3.10~5.30 深色玻璃带 */
  B.box('glass', 0.03, 2.20, z1 - z0, X - 0.03, 4.20, 0);
  for (let z = z0; z <= z1 + 1e-6; z += 2.00) B.box('frame', 0.22, 2.26, 0.10, X - 0.03, 4.20, z);
  B.box('frame', 0.24, 0.10, z1 - z0, X - 0.03, 3.10, 0);
  B.box('frame', 0.24, 0.14, z1 - z0, X - 0.03, 5.30, 0);
  /* 5.30~6.90 铝板 */
  B.box('skin', T, BROW_Y - 5.30, z1 - z0, CX, (5.30 + BROW_Y) / 2, 0);

  /* 竖向铝肋（1.15 间距，两段，中间让开玻璃带） */
  for (let z = z0 + 0.30; z < z1; z += 1.15) {
    B.box('skin2', 0.26, 3.10 - BASE_TOP, 0.12, X + 0.13, (BASE_TOP + 3.10) / 2, z);
    B.box('skin2', 0.26, BROW_Y - 5.30, 0.12, X + 0.13, (5.30 + BROW_Y) / 2, z);
  }
  /* 横向分缝 */
  for (let y = BASE_TOP + 0.9; y < BROW_Y - 0.1; y += 0.9) {
    if (y > 2.95 && y < 5.45) continue;
    B.box('frame', 0.02, 0.014, z1 - z0, X + 0.006, y, 0);
  }
  B.box('cyan', 0.055, 0.055, z1 - z0 - 0.30, X + 0.02, BROW_Y + 0.02, 0);
  B.box('cyan', 0.040, 0.040, z1 - z0 - 0.30, X + 0.02, BLD.H - 0.06, 0);

  /* 电路板刻线 */
  traces(B, 'x', X + 0.10, 5.86, [[-7.20, -4.60], [-3.40, 0.40], [1.60, 6.60]]);
  traces(B, 'x', X + 0.10, 6.52, [[-6.60, -1.80], [0.60, 6.90]]);
  traces(B, 'x', X + 0.10, 2.40, [[-7.00, -3.60], [1.40, 6.90]]);

  /* 转角刀旗（z 6.30，挑出 0.55） */
  B.box('frame', 0.52, 0.92, 0.09, X + 0.34, 6.10, 2.10);
  const bt = bladeTexture();
  for (const s of [1, -1]) {
    const p = new THREE.Mesh(
      new THREE.PlaneGeometry(2.42, 0.80),
      new THREE.MeshBasicMaterial({ map: bt, toneMapped: false })
    );
    p.name = 'BLD_刀旗' + s;
    p.position.set(X + 0.34 + s * 0.048, 6.10, 2.10);
    p.rotation.y = s > 0 ? Math.PI / 2 : -Math.PI / 2;
    B.parent.add(p);
  }

  /* 檐部 */
  brow(B, 'x', z0, z1, X - 0.05, 0.10);

  /* 墙上检修爬梯（到屋顶） */
  for (let y = 1.0; y < 8.0; y += 0.34) {
    B.box('steel', 0.50, 0.03, 0.03, X + 0.12, y, -6.60);
  }
  B.box('steel', 0.03, 7.4, 0.03, X + 0.26, 4.4, -6.86);
  B.box('steel', 0.03, 7.4, 0.03, X + 0.26, 4.4, -6.34);

  /* 立面柱 */
  faceColumns(B, 'x', X - T - 0.17, -6.40, 6.40, 3.20);
  linerWall(B, 'xpos');
}

/* ============================================================
 * ⑤ 侧立面（−x）：铝板 + 工艺百叶 + 卷帘门
 * ============================================================ */
function buildLeft(B) {
  const X = BLD.x0, T = BLD.T, CX = X + T / 2;
  const z0 = BLD.z0, z1 = BLD.z1;

  B.box('conc', T + 0.34, 0.40, z1 - z0 + 0.28, CX, 0.20, (z0 + z1) / 2);
  B.box('dark', 0.16, BASE_TOP - 0.40, z1 - z0, X + 0.10, (0.40 + BASE_TOP) / 2, 0);
  B.box('cyan', 0.055, 0.055, z1 - z0 - 0.20, X - 0.01, BASE_TOP - 0.02, 0);

  B.box('skin', T, BROW_Y - BASE_TOP, z1 - z0, CX, (BASE_TOP + BROW_Y) / 2, 0);
  for (let z = z0 + 0.30; z < z1; z += 1.15) {
    B.box('skin2', 0.26, BROW_Y - BASE_TOP, 0.12, X - 0.13, (BASE_TOP + BROW_Y) / 2, z);
  }
  for (let y = BASE_TOP + 0.9; y < BROW_Y - 0.1; y += 0.9) {
    B.box('frame', 0.02, 0.014, z1 - z0, X - 0.006, y, 0);
  }
  brow(B, 'x', z0, z1, X + 0.05, 0.10);
  B.box('cyan', 0.055, 0.055, z1 - z0 - 0.30, X - 0.02, BROW_Y + 0.02, 0);
  B.box('cyan', 0.040, 0.040, z1 - z0 - 0.30, X - 0.02, BLD.H - 0.06, 0);

  /* 工艺百叶（排风，z −2.4~1.2） */
  B.box('dark', 0.10, 2.30, 3.60, X - 0.06, 5.35, -0.60);
  for (let y = 4.30; y <= 6.34; y += 0.20) {
    B.box('steel', 0.14, 0.07, 3.44, X - 0.12, y, -0.60);
  }

  /* 卷帘门（物流门，z 3.0~6.0） */
  B.box('dark', 0.10, 2.70, 3.10, X - 0.06, 1.35, 4.50);
  for (let y = 0.42; y <= 2.55; y += 0.14) {
    B.box('skin2', 0.12, 0.10, 2.94, X - 0.11, y, 4.50);
  }
  B.box('frame', 0.18, 0.24, 0.90, X - 0.14, 2.66, 4.50);
  B.box('conc', 0.62, 0.26, 3.30, X - 0.40, 0.10, 4.50);

  /* 两根工艺排气管上屋顶 */
  for (const z of [-6.30, -5.62]) {
    B.cyl('steel', 0.13, 0.13, BLD.H - 0.10, 12, X - 0.32, (BLD.H - 0.10) / 2, z);
    B.cyl('frame', 0.17, 0.17, 0.16, 12, X - 0.32, 2.10, z);
  }

  faceColumns(B, 'x', X + T + 0.17, -6.40, 6.40, 3.20);
  linerWall(B, 'xneg');
}

/* ============================================================
 * ⑥ 后立面（−z）：被附楼挡去大半
 * ============================================================ */
function buildBack(B) {
  const Z = BLD.z0, T = BLD.T, CZ = Z + T / 2;
  const x0 = ANNEX.x1, x1 = BLD.x1;

  B.box('conc', x1 - x0 + 0.28, 0.40, T + 0.34, (x0 + x1) / 2, 0.20, CZ);
  B.box('dark', x1 - x0, BASE_TOP - 0.40, 0.16, (x0 + x1) / 2, (0.40 + BASE_TOP) / 2, Z + 0.10);
  B.box('skin', x1 - x0, BROW_Y - BASE_TOP, T, (x0 + x1) / 2, (BASE_TOP + BROW_Y) / 2, CZ);
  for (let x = x0 + 0.30; x < x1; x += 1.15) {
    B.box('skin2', 0.12, BROW_Y - BASE_TOP, 0.26, x, (BASE_TOP + BROW_Y) / 2, Z - 0.13);
  }
  for (let y = BASE_TOP + 0.9; y < BROW_Y - 0.1; y += 0.9) {
    B.box('frame', x1 - x0, 0.014, 0.02, (x0 + x1) / 2, y, Z - 0.006);
  }
  brow(B, 'z', x0, x1, Z + 0.05, 0.10);
  B.box('cyan', x1 - x0 - 0.30, 0.026, 0.026, (x0 + x1) / 2, BROW_Y + 0.02, Z - 0.01);

  /* 高位百叶（空调进风） */
  B.box('dark', 3.20, 1.30, 0.10, 4.20, 6.10, Z - 0.06);
  for (let y = 5.52; y <= 6.72; y += 0.18) {
    B.box('steel', 3.04, 0.07, 0.14, 4.20, y, Z - 0.11);
  }
  linerWall(B, 'zneg');
}

/* ============================================================
 * ⑦ 屋顶：屋面板 + 梁 + 抬高女儿墙 + 机组 + 光伏 + 桅杆
 * ============================================================ */
function buildRoof(B, done) {
  const { x0, x1, z0, z1, H, SLAB, PAR } = BLD;
  const w = x1 - x0, d = z1 - z0;
  const topOfSlab = H + SLAB;

  /* 屋面板 + 板底深色吊顶（否则从室内抬头是一大片浅灰） */
  B.box('roof', w, SLAB, d, 0, H + SLAB / 2, 0);
  B.box('inner', w - 0.10, 0.03, d - 0.10, 0, H - 0.015, 0);   // 水平吊顶（用薄盒，别再拿 plane 转 90°）
  /* 板下横梁（沿 x，每 4 m 一道） */
  for (let z = z0 + 4; z < z1; z += 4) {
    B.box('steel', w - 0.10, 0.46, 0.18, 0, H - 0.23, z);
  }
  /* 女儿墙（抬高 0.80，遮住机组 —— 参考实景「第五立面」做法） */
  B.box('skin', w + 0.10, PAR, 0.24, 0, topOfSlab + PAR / 2, z1 - 0.12);
  B.box('skin', w + 0.10, PAR, 0.24, 0, topOfSlab + PAR / 2, z0 + 0.12);
  B.box('skin', 0.24, PAR, d, x1 - 0.12, topOfSlab + PAR / 2, 0);
  B.box('skin', 0.24, PAR, d, x0 + 0.12, topOfSlab + PAR / 2, 0);
  /* 女儿墙下的一道阴影缝（让压顶"浮"起来） */
  B.box('dark', w + 0.02, 0.10, 0.03, 0, topOfSlab + 0.05, z1 + 0.005);
  B.box('dark', w + 0.02, 0.10, 0.03, 0, topOfSlab + 0.05, z0 - 0.005);
  B.box('dark', 0.03, 0.10, d, x1 + 0.005, topOfSlab + 0.05, 0);
  B.box('dark', 0.03, 0.10, d, x0 - 0.005, topOfSlab + 0.05, 0);
  /* 压顶 + 檐口灯线 */
  B.box('frame', w + 0.22, 0.06, 0.34, 0, topOfSlab + PAR + 0.03, z1 - 0.12);
  B.box('cyan', w - 0.60, 0.024, 0.024, 0, topOfSlab + 0.10, z1 + 0.005);

  /* 屋面检修通道 */
  for (let x = x0 + 1.6; x < x1 - 1.2; x += 1.2) {
    B.box('frame', 0.9, 0.012, 0.55, x, topOfSlab + 0.008, z1 - 2.2);
  }

  /* 风冷机组 ×5：两组靠前侧（从 +x/+z 方向看得见），一组靠后 */
  const CH = [[-5.30, 3.10], [-2.55, 3.10], [-5.30, -0.60], [1.30, -4.60], [3.95, -4.60]];
  for (const [cx, cz] of CH) {
    B.box('plant', 2.30, 1.46, 1.30, cx, topOfSlab + 0.73, cz);
    B.box('frame', 2.34, 0.10, 1.34, cx, topOfSlab + 1.50, cz);
    for (const dx of [-0.55, 0.55]) {
      B.cyl('frame', 0.52, 0.52, 0.03, 16, cx + dx, topOfSlab + 1.55, cz);
      B.cyl('plant', 0.44, 0.44, 0.05, 16, cx + dx, topOfSlab + 1.58, cz);
      for (let k = 0; k < 3; k++) {
        const a = (k / 3) * Math.PI * 2;
        B.box('frame', 0.36, 0.012, 0.09, cx + dx + Math.cos(a) * 0.20, topOfSlab + 1.60, cz + Math.sin(a) * 0.20);
      }
    }
    for (const dx of [-0.80, 0, 0.80]) B.box('frame', 0.05, 0.90, 0.05, cx + dx, topOfSlab + 0.10, cz - 0.62);
    /* 机组基础 */
    B.box('conc', 2.44, 0.10, 1.44, cx, topOfSlab + 0.05, cz);
  }

  /* 屋面走道（浅色压条，从检修门通到机组区） */
  for (let z = z0 + 0.9; z < z1 - 0.6; z += 0.62) {
    B.box('frame', 1.10, 0.014, 0.50, 4.10, topOfSlab + 0.012, z);
  }
  for (let x = 0.2; x < 3.9; x += 0.62) {
    B.box('frame', 0.50, 0.014, 1.10, x, topOfSlab + 0.012, z0 + 1.15);
  }
  /* 雨水斗 + 通气管（前侧两只是内排水，避开站名塔墩台） */
  for (const [dx, dz] of [[x0 + 0.9, z0 + 0.9], [x1 - 0.9, z0 + 0.9], [x0 + 0.9, z1 - 1.85], [x1 - 0.9, z1 - 1.85]]) {
    B.cyl('steel', 0.16, 0.16, 0.10, 10, dx, topOfSlab + 0.05, dz);
  }
  B.cyl('steel', 0.10, 0.10, 1.10, 10, 0.60, topOfSlab + 0.55, z0 + 2.10);
  B.cyl('frame', 0.14, 0.14, 0.08, 10, 0.60, topOfSlab + 1.14, z0 + 2.10);

  /* 排风筒 ×2（接到 −x 立面下来的两根管）
     —— 第 146 轮压低到 1.2 m：原来 3.1 m 高，正视角会从站名的字缝里
        长出来（远端的管子投影正好落在"片/热"之间），压到女儿墙以下就干净了 */
  for (const z of [-6.20, -5.55]) {
    B.cyl('steel', 0.13, 0.13, 1.20, 12, x0 + 0.42, topOfSlab + 0.60, z);
    B.cyl('frame', 0.18, 0.18, 0.20, 12, x0 + 0.42, topOfSlab + 1.24, z);
  }

  /* 光伏阵列（4 块，15° 倾角） */
  for (let i = 0; i < 4; i++) {
    const px = 1.30 + i * 1.62, pz = z0 + 2.60;
    const g = new THREE.BoxGeometry(1.52, 0.06, 1.00);
    g.rotateX(-0.26);
    g.translate(px, topOfSlab + 0.62, pz);
    B.add('pv', g);
    B.box('steel', 0.06, 0.55, 0.06, px - 0.6, topOfSlab + 0.28, pz - 0.35);
    B.box('steel', 0.06, 0.42, 0.06, px + 0.6, topOfSlab + 0.21, pz + 0.35);
  }

  /* 通信桅杆 + 航空障碍灯 */
  const mx = -6.85, mz = 6.60;     // 挪到左前角：别从站名的"芯"字后面长出来
  B.cyl('steel', 0.075, 0.11, 4.20, 10, mx, topOfSlab + 2.10, mz);
  for (let i = 0; i < 3; i++) {
    B.box('steel', 0.62, 0.035, 0.035, mx, topOfSlab + 1.20 + i * 1.10, mz);
  }
  B.box('steel', 0.34, 0.06, 0.34, mx, topOfSlab + 4.22, mz);
  const beacon = new THREE.Mesh(
    new THREE.SphereGeometry(0.075, 10, 8),
    new THREE.MeshBasicMaterial({ color: 0xff4a3d, transparent: true, opacity: 1 })
  );
  beacon.name = 'BLD_障碍灯';
  beacon.position.set(mx, topOfSlab + 4.34, mz);
  B.parent.add(beacon);
  if (done) done.beacon = beacon;

  /* 屋顶检修门（小方盒 + 门） */
  B.box('skin', 1.20, 0.60, 0.90, 4.10, topOfSlab + 0.30, z1 - 1.40);
  B.box('frame', 0.86, 0.46, 0.04, 4.10, topOfSlab + 0.24, z1 - 0.94);

  /* 屋顶站名塔（第 146 轮） */
  roofSign(B, done);
}

/* ============================================================
 * ⑦b 屋顶站名塔：墩台 → 立柱 → 主横梁 → 内龙骨 → 发光字
 * ------------------------------------------------------------
 * 细节见文件头 §六。要点：
 *   · 立柱/横梁全部深色（MB.frame），夜里只剩一排发光的字，
 *     这是科研楼楼顶字的处理方式 —— 结构不抢字；
 *   · 没有做"通长桁架 + 满堂腹杆"：那套在俯视角度会有一堆斜杆从
 *     字缝里穿出来，字读不成句；改成"梁 + 内龙骨"，杆件全落在
 *     字的上下沿之间，只有字缝里能看到两条水平细线，反而更像真的；
 *   · 字用「发光面 + 加色光晕片」，正面是字的形状、背面能看穿到骨架；
 *   · 位置在前檐内侧，字底 9.86 m，比女儿墙压顶高 0.66 m。
 * ============================================================ */

/* 任意两点之间的圆杆（背拉杆） */
function strut(B, k, p0, p1, r, seg = 7) {
  const a = new THREE.Vector3(p0[0], p0[1], p0[2]);
  const b = new THREE.Vector3(p1[0], p1[1], p1[2]);
  const d = b.clone().sub(a), L = d.length();
  const g = new THREE.CylinderGeometry(r, r, L, seg);
  g.applyQuaternion(new THREE.Quaternion()
    .setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
  g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
  B.add(k, g);
}

/* 单字贴图：字芯（白）+ 光晕（模糊的青色轮廓），透明底 —— 字的形状之外全透明 */
const GLYPH_FONT = 392;
const GLOW_PAD = 4 / 3;        // 光晕画布 540×668，字在里面同样是 392px

function glyphTex(ch, glow) {
  const W = glow ? 540 : 405, H = glow ? 668 : 501;
  const c = cv(W, H), g = c.getContext('2d');
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = '700 ' + GLYPH_FONT + 'px "Microsoft YaHei","Microsoft YaHei UI","PingFang SC",sans-serif';
  if (glow) {
    /* 只留模糊轮廓：字芯被糊掉，和发光面叠在一起不会出现"重影描边" */
    g.filter = 'blur(24px)';
    g.fillStyle = 'rgba(130,214,255,0.92)';
    g.fillText(ch, W / 2, H / 2 + 10);
    g.filter = 'none';
  } else {
    g.shadowColor = 'rgba(150,232,255,0.42)';
    g.shadowBlur = 16;
    g.fillStyle = '#e6f8ff';
    g.fillText(ch, W / 2, H / 2 + 10);
    g.shadowBlur = 0;
    g.fillStyle = '#ffffff';
    g.fillText(ch, W / 2, H / 2 + 10);
  }
  return tex(c);
}

function roofSign(B, done) {
  const top = BLD.H + BLD.SLAB;                 // 8.62 屋面板顶
  const n = SIGN.chars.length;
  const W = n * SIGN.pitch;                     // 12.40
  const x0 = -W / 2 + SIGN.pitch / 2;           // 首字中心 −5.58
  const cy = SIGN.y0 + SIGN.ch / 2;             // 字心 10.45
  const RAIL_B = 9.72, RAIL_T = 9.72;           // 内龙骨：只留字底下一道（不横穿字面）
  const POSTS = [-6.30, 0, 6.30];

  /* ① 屋面基础：0.80×0.80×0.50 混凝土墩台 + 预埋钢板 + 120 方管立柱 */
  for (const px of POSTS) {
    B.box('conc', 0.80, 0.50, 0.80, px, top + 0.25, SIGN.post);
    B.box('frame', 0.34, 0.05, 0.34, px, top + 0.525, SIGN.post);
    B.box('steel', 0.13, 0.62, 0.13, px, 9.41, SIGN.post);          // 9.12 → 9.72
    B.box('frame', 0.05, 0.18, 0.24, px + 0.09, top + 0.59, SIGN.post);   // 柱脚加劲
    B.box('frame', 0.05, 0.18, 0.24, px - 0.09, top + 0.59, SIGN.post);
  }

  /* ② 主横梁（字落在梁上）+ 内龙骨（上下横梁 + 三根立杆）
        —— 一律用哑光深色（MB.dark）：金属漆（MB.frame）的顶面会反出一条
        亮线，从字缝里透过去像一根灯管，字就读不成句了。 */
  B.box('dark', W + 0.44, 0.16, 0.15, 0, 9.64, SIGN.beam);
  B.box('dark', W + 0.10, 0.07, 0.07, 0, RAIL_B, SIGN.rail);
  for (const px of POSTS) B.box('dark', 0.05, 0.20, 0.05, px, 9.80, SIGN.post);

  /* ③ 抗风背拉杆（柱头 → 屋面地锚，三角形受力） */
  for (const px of POSTS) {
    strut(B, 'steel', [px, 9.62, 7.24], [px, 8.70, 5.90], 0.040);
    B.box('frame', 0.34, 0.05, 0.34, px, top + 0.035, 5.90);
  }

  /* ④ 发光字：正面发光面 + 后面一层加色光晕（字外全透明，能看穿到横梁） */
  const faceGeo = new THREE.PlaneGeometry(SIGN.cw, SIGN.ch);
  const haloGeo = new THREE.PlaneGeometry(SIGN.cw * GLOW_PAD, SIGN.ch * GLOW_PAD);
  const letters = [];
  for (let i = 0; i < n; i++) {
    const x = x0 + i * SIGN.pitch;
    const halo = new THREE.Mesh(haloGeo, new THREE.MeshBasicMaterial({
      map: glyphTex(SIGN.chars[i], true), transparent: true, depthWrite: false,
      toneMapped: false, blending: THREE.AdditiveBlending, color: 0x8fdcff, opacity: 0.50,
    }));
    halo.position.set(x, cy, SIGN.zh);
    halo.renderOrder = 3;
    halo.name = 'BLD_站名光晕_' + i;
    const face = new THREE.Mesh(faceGeo, new THREE.MeshBasicMaterial({
      map: glyphTex(SIGN.chars[i], false), transparent: true, depthWrite: false,
      toneMapped: false, color: 0xf2fbff,
    }));
    face.position.set(x, cy, SIGN.zf);
    face.renderOrder = 4;
    face.name = 'BLD_站名_' + SIGN.chars[i];
    B.parent.add(halo);
    B.parent.add(face);
    letters.push(face, halo);
  }

  /* ⑤ 电气：IP65 电源箱 + 桥架 + 检修爬梯（规范：标识背后预留检修爬梯） */
  B.box('plant', 0.54, 0.56, 0.34, 4.30, top + 0.28, 6.95);
  B.box('frame', 0.58, 0.05, 0.38, 4.30, top + 0.58, 6.95);
  B.box('neonG', 0.05, 0.03, 0.02, 4.55, top + 0.34, 7.13);           // 电源指示灯
  B.box('frame', 0.86, 0.07, 0.09, 3.60, top + 0.20, 7.05);           // 屋面桥架
  const LX = 5.48, LZ = 7.02;
  for (const dx of [-0.22, 0.22]) B.box('steel', 0.045, 2.30, 0.045, LX + dx, 9.83, LZ);
  for (let y = 8.74; y < 10.92; y += 0.30) B.box('steel', 0.44, 0.028, 0.028, LX, y, LZ);

  /* ⑥ 字牌底板（fascia）：0.52 m 高的深色金属封边，落在女儿墙压顶（9.26）上，
        把主梁/内龙骨与屋面的那道黑缝一起封住 —— 否则正视角看过去字是"浮"在
        一条黑洞上的。底板下沿压一道青色灯线，接住立面上的青色线脚。
        防雷不另立针：屋面通信桅杆（12.96 m）已是全场最高点，站名塔
        （字顶 11.04 m）落在它的滚球保护范围内。 */
  B.box('frame', W + 0.80, 0.52, 0.08, 0, 9.52, 7.60);
  B.box('cyan', W + 0.70, 0.030, 0.014, 0, 9.278, 7.664);

  /* ⑦ 屋顶洗光：加色椭圆，把整排字从黑屋面上"托"起来 */
  const gw = cv(256, 128), gg = gw.getContext('2d');
  const rg = gg.createRadialGradient(128, 64, 0, 128, 64, 128);
  rg.addColorStop(0, 'rgba(150,225,255,0.62)');
  rg.addColorStop(0.55, 'rgba(110,200,255,0.18)');
  rg.addColorStop(1, 'rgba(110,200,255,0)');
  gg.fillStyle = rg;
  gg.fillRect(0, 0, 256, 128);
  const wash = new THREE.Mesh(new THREE.PlaneGeometry(15.4, 2.8),
    new THREE.MeshBasicMaterial({
      map: tex(gw), transparent: true, opacity: 0.34, depthWrite: false,
      blending: THREE.AdditiveBlending, toneMapped: false,
    }));
  wash.rotation.x = -Math.PI / 2;
  wash.position.set(0, top + 0.014, 6.70);
  wash.renderOrder = 2;
  wash.name = 'BLD_站名洗光';
  B.parent.add(wash);

  if (done) done.sign = { W, x0, cy, top: SIGN.y0 + SIGN.ch, letters, wash };
}

/* ============================================================
 * ⑧ 动力附楼（−z 背后）：冷机/配电/特气，压低体量做主次
 * ============================================================ */
function buildAnnex(B) {
  const { x0, x1, z0, z1, H } = ANNEX;
  const w = x1 - x0, d = z1 - z0;

  B.box('conc', w + 0.20, 0.36, d + 0.20, (x0 + x1) / 2, 0.18, (z0 + z1) / 2);
  B.box('skin', w, H, d, (x0 + x1) / 2, H / 2, (z0 + z1) / 2);
  /* 竖向肋（较疏，做陪衬） */
  for (let x = x0 + 0.40; x < x1; x += 0.62) {
    B.box('skin2', 0.07, H - 0.20, 0.08, x, H / 2, z0 - 0.05);
    B.box('skin2', 0.08, H - 0.20, 0.07, x1 + 0.05, H / 2, (z0 + z1) / 2);
  }
  /* 后立面横向百叶（进风） */
  B.box('dark', 5.60, 2.00, 0.10, -3.00, 2.60, z0 - 0.06);
  for (let y = 1.66; y <= 3.52; y += 0.18) {
    B.box('frame', 5.44, 0.07, 0.14, -3.00, y, z0 - 0.11);
  }
  /* 屋面板 + 女儿墙 */
  B.box('roof', w, 0.20, d, (x0 + x1) / 2, H + 0.10, (z0 + z1) / 2);
  B.box('skin', w, 0.36, 0.20, (x0 + x1) / 2, H + 0.38, z0 + 0.10);
  B.box('skin', 0.20, 0.36, d, x1 - 0.10, H + 0.38, (z0 + z1) / 2);
  B.box('skin', 0.20, 0.36, d, x0 + 0.10, H + 0.38, (z0 + z1) / 2);
  /* 女儿墙上一圈横向百叶屏（遮住机组，也让附楼不至于是个白盒子） */
  for (const [ax, az, aw, ad] of [[(x0 + x1) / 2, z0 + 0.10, w, 0.06],
                                   [x1 - 0.10, (z0 + z1) / 2, 0.06, d],
                                   [x0 + 0.10, (z0 + z1) / 2, 0.06, d]]) {
    for (let yy = H + 0.22; yy < H + 0.56; yy += 0.11) {
      B.box('steel', Math.max(aw, 0.14), 0.05, Math.max(ad, 0.14), ax, yy, az);
    }
  }
  /* 屋顶两台冷机 + 一台配电箱 */
  for (let i = 0; i < 2; i++) {
    const cx = -5.30 + i * 2.40;
    B.box('plant', 1.90, 1.10, 1.15, cx, H + 0.75, (z0 + z1) / 2);
    B.cyl('frame', 0.44, 0.44, 0.03, 14, cx, H + 1.31, (z0 + z1) / 2);
    B.cyl('plant', 0.36, 0.36, 0.05, 14, cx, H + 1.34, (z0 + z1) / 2);
  }
  /* 附楼到主楼的工艺管束（上翻接入主楼屋面） */
  const pz = z1 - 0.30;
  for (const dx of [-0.30, 0, 0.30]) {
    B.cyl('steel', 0.075, 0.075, 2.10, 10, -1.60 + dx, H + 0.90, pz, 'z');
  }
  B.box('steel', 0.90, 0.10, 0.60, -1.60, H + 0.30, pz);
  /* 附楼侧面小门 + 壁灯 */
  B.box('frame', 0.05, 2.10, 0.95, x1 + 0.04, 1.05, (z0 + z1) / 2 - 0.30);
  B.box('dark', 0.05, 2.10, 1.10, x1 + 0.02, 1.05, (z0 + z1) / 2 - 0.30);
  B.box('warm', 0.06, 0.10, 0.22, x1 + 0.06, 2.45, (z0 + z1) / 2 - 0.72);
}

/* ============================================================
 * ⑨ 室内：柱网 + 环廊地面 + 内衬墙 + 技术夹层走道 + 管线 + 安全设施
 * ============================================================ */
function buildInterior(B) {
  const xIn = BLD.x1 - BLD.T, zIn = BLD.z1 - BLD.T;     // 内表面 ±6.94 / ±7.74
  const H = BLD.H;

  /* --- 环廊地面（比实验室地坪低 16 mm，避免 z 冲突） --- */
  const fw = (xIn + 0.10) * 2, fd = (zIn + 0.10) * 2;
  B.box('conc', fw, 0.02, fd, 0, -0.02, 0);
  /* 2 m 分格缝（细窄暗条） */
  for (let x = -6; x <= 6; x += 2) B.box('frame', 0.02, 0.024, fd, x, -0.015, 0);
  for (let z = -7; z <= 7; z += 2) B.box('frame', fw, 0.024, 0.02, 0, -0.015, z);

  /* --- 四角柱（永远在）；其余沿立面的柱由各立面自己带，剖视时跟着墙一起切掉 --- */
  const cols = [[xIn - 0.17, zIn - 0.17], [-(xIn - 0.17), zIn - 0.17],
                [xIn - 0.17, -(zIn - 0.17)], [-(xIn - 0.17), -(zIn - 0.17)]];
  for (const [cx, cz] of cols) {
    B.box('steel', 0.34, H - 0.30, 0.34, cx, (H - 0.30) / 2, cz);
    B.box('frame', 0.46, 0.05, 0.46, cx, 0.02, cz);          // 柱脚板
    B.box('frame', 0.40, 0.10, 0.40, cx, H - 0.34, cz);      // 柱头
  }

  /* --- 地面安全通道线（环通一圈，黄色） --- */
  for (const z of [-6.10, 6.10]) B.box('paintY', 11.0, 0.006, 0.07, 0, 0.0, z);
  for (const x of [-6.10, 6.10]) B.box('paintY', 0.07, 0.006, 11.0, x, 0.0, 0);

  /* --- 实验室四周的检修净距警戒线（琥珀，离机身 1.0 m） --- */
  B.box('paintW', 0.05, 0.006, 8.6, -4.95, 0.0, 0);
  B.box('paintW', 0.05, 0.006, 8.6, 4.95, 0.0, 0);

  /* --- 技术夹层走道（−z 侧，标高 5.55，宽 1.4） --- */
  const cw = 12.60, cz2 = -7.02;
  B.box('steel', cw, 0.06, 1.40, 0, 5.55, cz2);
  for (let x = -6.2; x <= 6.2 + 1e-6; x += 0.42) {          // 格栅条
    B.box('frame', 0.03, 0.02, 1.36, x, 5.59, cz2);
  }
  for (let x = -6.2; x <= 6.2 + 1e-6; x += 1.80) {          // 立柱 + 栏杆
    B.box('steel', 0.05, 1.05, 0.05, x, 6.11, cz2 + 0.66);
  }
  B.box('steel', cw, 0.05, 0.05, 0, 6.62, cz2 + 0.66);
  B.box('steel', cw, 0.04, 0.04, 0, 6.16, cz2 + 0.66);
  /* 走道支撑斜撑 */
  for (let x = -5.4; x <= 5.4 + 1e-6; x += 2.7) {
    B.box('steel', 0.07, 0.90, 0.07, x, 5.10, cz2 - 0.55);
  }
  /* 走道两端的爬梯 */
  for (const lx of [-6.55, 6.55]) {
    B.box('steel', 0.05, 4.60, 0.05, lx - 0.22, 3.30, cz2 - 0.55);
    B.box('steel', 0.05, 4.60, 0.05, lx + 0.22, 3.30, cz2 - 0.55);
    for (let y = 1.30; y < 5.50; y += 0.30) {
      B.box('steel', 0.44, 0.03, 0.03, lx, y, cz2 - 0.55);
    }
  }

  /* --- 管线：沿 −z 内墙的两根工艺管 + 桥架（走道上方） --- */
  for (const dx of [-0.26, 0.26]) {
    B.cyl('steel', 0.14, 0.14, 13.60, 12, dx, 7.30, 0, 'z');
  }
  for (let z = -6.4; z <= 6.4 + 1e-6; z += 2.2) {
    B.box('frame', 0.72, 0.06, 0.06, 0, 7.46, z);
    B.box('frame', 0.05, 0.36, 0.05, 0, 7.62, z);
  }
  /* 桥架（沿 −x 墙，z 向） */
  B.box('frame', 0.70, 0.10, 13.00, -6.60, 7.55, 0);
  for (let z = -6.0; z <= 6.0 + 1e-6; z += 1.5) {
    B.box('steel', 0.74, 0.03, 0.04, -6.60, 7.62, z);
  }

  /* 内衬墙不在这里做 —— 它必须跟着各自立面一起剖（见 linerWall） */

  /* --- 环廊道具（给尺度参照，全部在设备包围盒之外） --- */
  /* 工具柜 */
  B.box('plant', 0.50, 1.55, 1.10, -6.55, 0.78, 3.30);
  B.box('frame', 0.52, 0.04, 1.12, -6.55, 1.57, 3.30);
  for (let i = 0; i < 4; i++) B.box('frame', 0.02, 0.30, 1.02, -6.29, 0.30 + i * 0.38, 3.30);
  /* 移动式焊烟净化器（万向臂 + 软管） */
  B.box('plant', 0.60, 0.60, 0.60, -6.30, 0.30, -4.60);
  B.cyl('steel', 0.05, 0.05, 1.30, 8, -6.30, 1.20, -4.60);
  B.cyl('frame', 0.09, 0.09, 0.50, 10, -6.10, 1.80, -4.35, 'x');
  B.box('dark', 0.24, 0.10, 0.24, -6.30, 0.63, -4.60);
  B.box('neonG', 0.10, 0.02, 0.02, -6.30, 0.63, -4.48);
  /* 两个托盘 + 料箱 */
  for (const [px, pz] of [[5.60, -5.30], [5.60, -4.55]]) {
    B.box('skin2', 1.10, 0.12, 0.90, px, 0.07, pz);
    B.box('dark', 0.80, 0.46, 0.64, px, 0.36, pz);
    B.box('frame', 0.82, 0.03, 0.66, px, 0.60, pz);
  }
  /* 锥桶 */
  for (const [cx2, cz2] of [[4.60, 6.10], [-4.60, 6.10]]) {
    B.cyl('amber', 0.10, 0.20, 0.62, 10, cx2, 0.31, cz2);
    B.cyl('dark', 0.22, 0.22, 0.04, 10, cx2, 0.02, cz2);
  }

  /* --- 安全设施：灭火器箱、消防软管卷盘、疏散指示 --- */
  for (const [mx, mz, ry] of [[-6.82, 2.60, Math.PI / 2], [6.82, -4.20, -Math.PI / 2]]) {
    B.box('dark', 0.16, 0.72, 0.56, mx, 1.05, mz);
    B.box('red', 0.14, 0.30, 0.46, mx + (mx > 0 ? -0.02 : 0.02), 1.12, mz);
  }
  B.box('dark', 0.42, 0.42, 0.20, -6.80, 1.50, -2.80);
  B.box('steel', 0.34, 0.34, 0.06, -6.72, 1.50, -2.80);
  B.box('neonG', 0.34, 0.12, 0.03, 0.0, 3.20, -7.70);      // 疏散指示（后墙）
}

/* ============================================================
 * ⑩ 场地：广场板 + 花池 + 灯杆 + 系船柱 + 集装箱堆场
 * ============================================================ */
function buildSite(B) {
  /* 广场板 */
  const g = new THREE.PlaneGeometry(SITE, SITE);
  g.rotateX(-Math.PI / 2);
  g.translate(0, SITE_Y, 0);
  const site = new THREE.Mesh(g, new THREE.MeshStandardMaterial({
    map: siteTexture(), roughness: 0.92, metalness: 0.06,
  }));
  site.name = 'BLD_广场';
  site.castShadow = false;
  site.receiveShadow = true;
  B.parent.add(site);

  /* 夜间光池：加色混合的圆片，压在广场上（不投光、不进阴影，纯粹是"地上一滩光"） */
  const pc = cv(256, 256), pg2 = pc.getContext('2d');
  const grd = pg2.createRadialGradient(128, 128, 0, 128, 128, 128);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.35, 'rgba(255,255,255,0.42)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  pg2.fillStyle = grd; pg2.fillRect(0, 0, 256, 256);
  const poolTex = tex(pc);
  const poolMat = (col, op) => new THREE.MeshBasicMaterial({
    map: poolTex, color: col, transparent: true, opacity: op,
    blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
  });
  const poolAt = (x, z, r, col, op) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(r * 2, r * 2), poolMat(col, op));
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, SITE_Y + 0.006, z);
    m.name = 'BLD_光池';
    m.renderOrder = 2;
    B.parent.add(m);
  };
  for (const [px, pz] of [[-10.6, 11.0], [11.2, 11.0], [-10.6, -9.0], [11.2, -9.0]]) {
    poolAt(px, pz, 6.2, 0x9fd4ff, 0.22);
  }
  poolAt(5.15, 9.50, 5.4, 0xffe0b0, 0.20);
  poolAt(5.15, 8.60, 3.0, 0xfff0d8, 0.26);

  /* 入口两侧折线台地花池（参考实景「用折线台地消解高差」） */
  const planters = [[-0.20, 9.05, 2.60, 10.75], [8.30, 9.10, 11.30, 10.40]];
  for (const [a, b, c, d] of planters) {
    B.box('conc', c - a, 0.34, d - b, (a + c) / 2, 0.14, (b + d) / 2);
    B.box('soil', c - a - 0.16, 0.06, d - b - 0.16, (a + c) / 2, 0.31, (b + d) / 2);
    for (let x = a + 0.30; x < c - 0.20; x += 0.42) {
      for (let z = b + 0.30; z < d - 0.20; z += 0.42) {
        B.box('green', 0.28, 0.16, 0.28, x, 0.40, z);
      }
    }
  }

  /* 系船柱（防撞） */
  for (const [bx, bz] of [[2.0, 9.10], [7.2, 9.10], [-2.6, 9.10], [-7.2, 9.10]]) {
    B.cyl('steel', 0.10, 0.12, 0.90, 10, bx, 0.45, bz);
    B.cyl('frame', 0.13, 0.13, 0.06, 10, bx, 0.92, bz);
  }

  /* 灯杆 ×4（8 m 高，青色灯头） */
  for (const [px, pz] of [[-10.6, 11.0], [11.2, 11.0], [-10.6, -9.0], [11.2, -9.0]]) {
    B.cyl('steel', 0.09, 0.13, 8.00, 10, px, 4.00, pz);
    B.box('steel', 0.90, 0.10, 0.10, px + (px > 0 ? -0.45 : 0.45), 7.95, pz);
    B.box('dark', 0.46, 0.10, 0.30, px + (px > 0 ? -0.90 : 0.90), 7.86, pz);
    B.box('warm', 0.38, 0.02, 0.22, px + (px > 0 ? -0.90 : 0.90), 7.80, pz);
  }

  /* 西侧卸货场：2 个集装箱 + 电缆盘 + 变压器 */
  for (let i = 0; i < 2; i++) {
    const cz = -4.20 + i * 2.55;
    B.box('steel2', 6.00, 2.60, 2.44, -14.20, 1.30, cz);
    for (let x = -17.0; x <= -11.4; x += 0.34) {
      B.box('frame', 0.05, 2.40, 0.05, x, 1.30, cz - 1.23);
      B.box('frame', 0.05, 2.40, 0.05, x, 1.30, cz + 1.23);
    }
    B.box('frame', 6.06, 0.08, 2.50, -14.20, 2.62, cz);
  }
  B.cyl('steel', 0.70, 0.70, 0.90, 18, -11.60, 0.45, 1.90);
  B.cyl('frame', 0.74, 0.74, 0.06, 18, -11.60, 0.92, 1.90);
  B.box('plant', 1.60, 1.90, 1.20, -11.80, 0.95, -8.20);
  for (let i = 0; i < 5; i++) B.box('frame', 0.90, 0.04, 0.03, -11.80, 1.35 + i * 0.16, -8.19);

  /* 场地边界警示（东侧车行道边） */
  for (let z = -7.0; z <= 7.0; z += 3.5) {
    B.box('conc', 0.30, 0.55, 0.30, 12.60, 0.24, z);
  }
}

/* ============================================================
 * 装配 + 剖视显隐
 * ============================================================ */
export function buildBuilding(viewer) {
  const root = new THREE.Group();
  root.name = 'BLD_研究站';
  viewer.scene.add(root);

  /* 六个桶：四个立面各自成组（可整组剖掉）、屋面、其余常显 */
  const mk = (name) => {
    const g = new THREE.Group();
    g.name = name;
    root.add(g);
    const B = Bucket();
    B.parent = g;
    return { g, B };
  };
  const GZP = mk('BLD_正立面');
  const GXP = mk('BLD_右立面');
  const GXN = mk('BLD_左立面');
  const GZN = mk('BLD_后立面');
  const GRF = mk('BLD_屋面');
  const GIN = mk('BLD_室内');
  const GAN = mk('BLD_附楼');
  const GST = mk('BLD_场地');

  const beaconBox = {};
  buildFront(GZP.B);
  buildRight(GXP.B);
  buildLeft(GXN.B);
  buildBack(GZN.B);
  buildRoof(GRF.B, beaconBox);
  buildInterior(GIN.B);
  buildAnnex(GAN.B);
  buildSite(GST.B);

  const meshes = [
    ...GZP.B.flush(GZP.g), ...GXP.B.flush(GXP.g),
    ...GXN.B.flush(GXN.g), ...GZN.B.flush(GZN.g),
    ...GRF.B.flush(GRF.g), ...GIN.B.flush(GIN.g),
    ...GAN.B.flush(GAN.g), ...GST.B.flush(GST.g),
  ];

  /* 环廊两盏弱补光（强度 10 / 距离 12），只在两端，不进实验室 2 m 以内 */
  for (const lz of [-6.20, 6.20]) {
    const pl = new THREE.PointLight(0xa9d8ff, 10, 12, 2);
    pl.position.set(0, 6.60, lz);
    root.add(pl);
  }

  /* ---- 剖视：镜头在哪一面外侧，就剖掉哪一面（远处恢复完整） ---- */
  const state = { cutaway: true };  // 工具条「站房剖视」可关掉，关掉后永远是一整栋房子
  const FAR = 30.0;                 // 超过这个距离 = 看「一整栋房子」
  const ROOF_HIDE_Y = 9.30;         // 高于女儿墙时掀掉屋顶，俯视看得见室内
  const cam = viewer.camera;
  const center = new THREE.Vector3(0, 4.4, 0);
  let t = 0;

  const tick = () => {
    const c = cam.position;
    const far = !state.cutaway || c.distanceTo(center) > FAR;
    const m = 0.10;
    GZP.g.visible = far || c.z <= BLD.z1 + m;
    GZN.g.visible = far || c.z >= BLD.z0 - m;
    GXP.g.visible = far || c.x <= BLD.x1 + m;
    GXN.g.visible = far || c.x >= BLD.x0 - m;
    GRF.g.visible = far || c.y <= ROOF_HIDE_Y;
    GAN.g.visible = far || c.z >= ANNEX.z0 - m;
    /* 障碍灯慢闪（0.6 Hz 方波） */
    if (beaconBox.beacon) {
      t += 0.016;
      beaconBox.beacon.material.opacity = (Math.sin(t * 3.6) > 0) ? 1 : 0.12;
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);

  console.log('[Twin] 研究站站房装配完成：14.4 × 16.0 × 9.4 m（净高 8.4），' +
    meshes.length + ' 个合批网格；立面四组可剖视，FAR=' + FAR + ' m；' +
    '屋顶站名「' + SIGN.chars.join('') + '」' + SIGN.chars.length + ' 字 / 整排 ' +
    (SIGN.chars.length * SIGN.pitch).toFixed(2) + ' m');

  return { root, meshes, state, FAR, groups: { GZP, GXP, GXN, GZN, GRF, GIN, GAN, GST }, BLD, ANNEX, sign: beaconBox.sign };
}
