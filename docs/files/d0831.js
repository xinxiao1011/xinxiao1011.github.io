/**
 * 芯片散热器制程实验室 —— 数字孪生场景外壳（第 144 轮）
 * ============================================================
 * 用户口径：
 *   「设备名字就是芯片散热器，主要干的事情就是对芯片进行一系列处理。
 *     请结合这个设备的工作特性原理，为我建造一个类似于芯片处理科学研究所的场景。
 *     请注意，这个空间不要太大，只是作为模板，但是必须有科技感，
 *     让这个设备处于这个空间里不违和。先不要建太大了。」
 *
 * 一、为什么是这个布局
 * ------------------------------------------------------------
 * 设备实测包围盒（tools/qa/probe144a.js）：
 *   x −1.509 ~ 1.374（2.88 m）  z −2.800 ~ 2.800（5.60 m）  y −0.020 ~ 3.983
 * 即一台 2.9 × 5.6 m、高 4 m 的「芯片散热器制程单元」，正面（操作面）朝 +z，
 * 下料机械手 / 成品盘一侧是人的通道。所以房间取 **7.8 × 10.5 × 4.56 m**：
 * 四边各留 2.3~2.5 m 的检修/操作通道 —— 这是洁净室里一台设备的最小合理房格，
 * 既不会「大而无当」，也不会让 4 m 高的机器顶到吊顶。
 *
 * 二、为什么只建两面墙 + 一面玻璃
 * ------------------------------------------------------------
 * 数字孪生的相机是围绕着机器转的（360°）。四面砌满墙，转到背面就只剩一堵墙；
 * 所以这里做成**一个洁净间工位（bay）**：
 *   · 后墙 z = −5.25、左墙 x = −3.90 —— 实体墙，做标识带、数据大屏、实验台、物料架；
 *   · 右墙 x = +3.90 —— **玻璃隔断**（双层玻璃观感 + 铝合金立梃），从外侧能看进车间，
 *     转到背面也是通透的，不挡视线；
 *   · 正面（+z）不砌墙 —— 那是操作通道与相机默认机位所在的一侧，留开敞。
 * 吊顶不做整块板，做**明架吊顶**（格栅梁 + 线性灯 + FFU 风机过滤单元）：
 * 相机 z=4.78 在吊顶之上时不会被一块板糊住，从下往上看又确实是实验室的顶。
 *
 * 三、科技感从哪来（不靠贴图堆，靠「有依据的细节」）
 * ------------------------------------------------------------
 *   ① 地面：环氧自流平 + 600 mm 架空地板缝 + **PCB 走线暗纹**（呼应「芯片」），
 *      机身四周一圈琥珀色**安全警戒虚线**（真实现场就是这么画的）；
 *   ② 后墙：设备标识带（背发光）、制程数据大屏（良率/节拍/温度曲线/晶圆图）、
 *      实验台 + 显示器 + 芯片料盘、顶部的工艺排风管与桥架；
 *   ③ 左墙：芯片料架（放晶圆盒/料盘）、特气柜（N₂/Ar 气瓶）、配电柜（指示灯）、
 *      工艺流程看板、安全出口门；
 *   ④ 吊顶：格栅梁 + 两道线性工位灯 + 4 台 FFU；
 *   ⑤ 地面：芯片转运料车。
 * 所有东西都**贴着墙 / 在通道外侧**，机身 2.3 m 内一律留空 —— 不与机械臂、
 * 不与安全光幕、不与任何现有流程动作产生干涉（第 142/143 轮定下的交付底线）。
 *
 * 四、性能
 * ------------------------------------------------------------
 * 全部静态几何按材质合批（mergeGeometries），整间屋子约 20 个 draw call；
 * 纹理全部用 canvas 现画（无外部资源、无网络请求），1024~1660 px 级别。
 */

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/* ---------------- 尺寸（米） ---------------- */
const LAB = {
  x0: -3.90, x1: 3.90,      // 左右墙内表面
  z0: -5.25, z1: 5.25,      // 后墙内表面 / 前开敞边
  /* 层高 5.10：默认机位在 y=4.78（resetView 按台体 + 臂顶取景算出来的，9 米外 25.8° 俯角），
     **相机以上的东西默认画面看不到**（画面上边缘仰角只有 3.3°，6 m 外才勉强带进 0.35 m）。
     层高 4.56 时相机几乎贴着吊顶，前方 0.5 m 的 FFU 会糊住半个屏幕；
     抬到 5.10 之后，近处的梁/风机全部移出画外，远处的吊顶与灯带正好落在画面顶边，形成景深。 */
  H: 5.10,
  T: 0.16,                  // 墙厚
};
/* 地面比房间多探出 0.25 m，压在墙下，避免墙脚出现缝 */
const FLOOR = { x0: LAB.x0 - 0.25, x1: LAB.x1 + 0.25, z0: LAB.z0 - 0.25, z1: LAB.z1 + 0.25 };

const CYAN = 0x2fd4ee;

/* ---------------- 材质 ---------------- */
const M = {
  wall:    new THREE.MeshStandardMaterial({ color: 0x26313d, roughness: 0.93, metalness: 0.12 }),
  wallLow: new THREE.MeshStandardMaterial({ color: 0x19222c, roughness: 0.88, metalness: 0.20 }),
  seam:    new THREE.MeshStandardMaterial({ color: 0x090f16, roughness: 0.85, metalness: 0.25 }),
  panel:   new THREE.MeshStandardMaterial({ color: 0x2a3641, roughness: 0.50, metalness: 0.55 }),
  steel:   new THREE.MeshStandardMaterial({ color: 0x9aa8b7, roughness: 0.34, metalness: 0.88 }),
  alu:     new THREE.MeshStandardMaterial({ color: 0xb6c2ce, roughness: 0.40, metalness: 0.75 }),
  black:   new THREE.MeshStandardMaterial({ color: 0x0b1117, roughness: 0.72, metalness: 0.35 }),
  rubber:  new THREE.MeshStandardMaterial({ color: 0x080c10, roughness: 0.97, metalness: 0.05 }),
  amber:   new THREE.MeshStandardMaterial({ color: 0xc99a33, roughness: 0.58, metalness: 0.35 }),
  white:   new THREE.MeshStandardMaterial({ color: 0xd9e6f1, roughness: 0.55, metalness: 0.20 }),
  glass:   new THREE.MeshPhysicalMaterial({
    color: 0x8fd3ea, transparent: true, opacity: 0.09, roughness: 0.06,
    metalness: 0.0, side: THREE.DoubleSide, depthWrite: false,
  }),
  glowC:   new THREE.MeshBasicMaterial({ color: 0x86e6ff }),
  glowW:   new THREE.MeshBasicMaterial({ color: 0xe6f4ff }),
  glowG:   new THREE.MeshBasicMaterial({ color: 0x3fe08c }),
  glowR:   new THREE.MeshBasicMaterial({ color: 0xff5147 }),
  glowA:   new THREE.MeshBasicMaterial({ color: 0xffc247 }),
};

/* ---------------- 画布工具 ---------------- */
function cv(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}
function tex(c, opt = {}) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = opt.linear ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (opt.repeat) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(opt.repeat[0], opt.repeat[1]);
  }
  return t;
}
/* 伪随机（固定种子，保证每次刷新纹理一模一样，便于截图比对） */
function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/* ---------------- 几何合批 ---------------- */
function Bucket() {
  const bag = new Map();
  const api = {
    add(k, g) {
      if (!bag.has(k)) bag.set(k, []);
      bag.get(k).push(g);
      return api;
    },
    box(k, w, h, d, x, y, z, ry) {
      const g = new THREE.BoxGeometry(w, h, d);
      if (ry) g.rotateY(ry);
      g.translate(x, y, z);
      return api.add(k, g);
    },
    /* 单面板（法线朝 +z，用 ry 转到需要的朝向）。
       墙面用它而不是盒子：盒子从外面看是一堵实墙，相机转到背面设备就被挡死了；
       单面板从背后看会被背面剔除掉，等于天然的「剖视」。 */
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
    sphere(k, r, x, y, z) {
      const g = new THREE.SphereGeometry(r, 12, 8);
      g.translate(x, y, z);
      return api.add(k, g);
    },
    flush(parent) {
      const out = [];
      for (const [k, list] of bag) {
        const g = list.length > 1 ? mergeGeometries(list, false) : list[0];
        if (!g) continue;
        const mesh = new THREE.Mesh(g, M[k]);
        mesh.name = 'LAB_' + k;
        mesh.castShadow = !(k === 'glass');
        mesh.receiveShadow = true;
        parent.add(mesh);
        out.push(mesh);
      }
      return out;
    },
  };
  return api;
}

/* ============================================================
 * ① 地面：环氧地坪 + 600 架空地板缝 + PCB 走线 + 安全警戒线
 * ============================================================ */
function floorTextures() {
  const PPM = 200;                                     // 200 px/m
  const W = Math.round((FLOOR.x1 - FLOOR.x0) * PPM);   // 1660
  const H = Math.round((FLOOR.z1 - FLOOR.z0) * PPM);   // 2220
  const px = x => (x - FLOOR.x0) * PPM;
  const pz = z => (z - FLOOR.z0) * PPM;

  const c = cv(W, H);
  const x = c.getContext('2d');

  /* --- 底色：中间略亮、四周压暗（环氧自流平在灯下的观感） --- */
  const bg = x.createRadialGradient(W * 0.5, H * 0.46, H * 0.06, W * 0.5, H * 0.46, H * 0.78);
  bg.addColorStop(0, '#101a24');
  bg.addColorStop(0.55, '#0b131b');
  bg.addColorStop(1, '#060a10');
  x.fillStyle = bg;
  x.fillRect(0, 0, W, H);

  /* --- 地坪的斑驳（很淡，只是不让地面像纯色板） --- */
  const r0 = rng(20261129);
  x.globalAlpha = 0.14;
  for (let i = 0; i < 2600; i++) {
    const rr = 2 + r0() * 26;
    x.fillStyle = r0() > 0.5 ? '#1b2b3a' : '#050a0f';
    x.beginPath();
    x.arc(r0() * W, r0() * H, rr, 0, Math.PI * 2);
    x.fill();
  }
  x.globalAlpha = 1;

  /* --- 600 mm 架空地板分缝 + 2.4 m 大板缝 --- */
  x.lineWidth = 1.6;
  x.strokeStyle = 'rgba(120,170,210,0.055)';
  for (let gx = Math.ceil(FLOOR.x0 / 0.6) * 0.6; gx < FLOOR.x1; gx += 0.6) {
    x.beginPath(); x.moveTo(px(gx), 0); x.lineTo(px(gx), H); x.stroke();
  }
  for (let gz = Math.ceil(FLOOR.z0 / 0.6) * 0.6; gz < FLOOR.z1; gz += 0.6) {
    x.beginPath(); x.moveTo(0, pz(gz)); x.lineTo(W, pz(gz)); x.stroke();
  }
  x.lineWidth = 2.4;
  x.strokeStyle = 'rgba(120,185,225,0.085)';
  for (let gx = Math.ceil(FLOOR.x0 / 2.4) * 2.4; gx < FLOOR.x1; gx += 2.4) {
    x.beginPath(); x.moveTo(px(gx), 0); x.lineTo(px(gx), H); x.stroke();
  }
  for (let gz = Math.ceil(FLOOR.z0 / 2.4) * 2.4; gz < FLOOR.z1; gz += 2.4) {
    x.beginPath(); x.moveTo(0, pz(gz)); x.lineTo(W, pz(gz)); x.stroke();
  }

  /* --- PCB 走线暗纹：八方向折线，从通道往机身方向汇聚（呼应「芯片处理」） --- */
  const r1 = rng(880301);
  const TRACES = [];
  for (let i = 0; i < 46; i++) {
    let sx = FLOOR.x0 + 0.6 + r1() * (FLOOR.x1 - FLOOR.x0 - 1.2);
    let sz = FLOOR.z0 + 0.6 + r1() * (FLOOR.z1 - FLOOR.z0 - 1.2);
    // 机身安全区里不画（那块地是设备正下方，画了也看不见，还容易显脏）
    if (sx > -2.2 && sx < 2.1 && sz > -3.5 && sz < 3.5) continue;
    const pts = [[sx, sz]];
    let dir = Math.floor(r1() * 8);
    const n = 3 + Math.floor(r1() * 5);
    for (let s = 0; s < n; s++) {
      const len = 0.22 + r1() * 0.85;
      const a = dir * Math.PI / 4;
      sx += Math.cos(a) * len;
      sz += Math.sin(a) * len;
      pts.push([sx, sz]);
      dir = (dir + (r1() > 0.55 ? 1 : 7)) % 8;         // 只走 45°/90°
    }
    TRACES.push(pts);
  }

  const drawTraces = (ctx, strong) => {
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const pts of TRACES) {
      ctx.beginPath();
      ctx.moveTo(px(pts[0][0]), pz(pts[0][1]));
      for (let i = 1; i < pts.length; i++) ctx.lineTo(px(pts[i][0]), pz(pts[i][1]));
      ctx.strokeStyle = strong ? 'rgba(60,215,245,0.55)' : 'rgba(48,190,225,0.16)';
      ctx.lineWidth = strong ? 2.0 : 1.8;
      if (strong) { ctx.shadowColor = 'rgba(60,215,245,0.9)'; ctx.shadowBlur = 7; }
      ctx.stroke();
      ctx.shadowBlur = 0;
      // 焊盘
      const last = pts[pts.length - 1];
      ctx.beginPath();
      ctx.arc(px(last[0]), pz(last[1]), strong ? 3.2 : 2.4, 0, Math.PI * 2);
      ctx.fillStyle = strong ? 'rgba(120,235,255,0.75)' : 'rgba(60,190,225,0.25)';
      ctx.fill();
    }
  };
  drawTraces(x, false);

  /* --- 机身四周的安全警戒虚线（琥珀色，真实现场画法） --- */
  const ZONE = { x0: -1.95, x1: 1.82, z0: -3.25, z1: 3.25 };
  x.save();
  x.setLineDash([0.26 * PPM, 0.14 * PPM]);
  x.lineWidth = 0.075 * PPM;
  x.strokeStyle = 'rgba(224,172,52,0.62)';
  x.strokeRect(px(ZONE.x0), pz(ZONE.z0), (ZONE.x1 - ZONE.x0) * PPM, (ZONE.z1 - ZONE.z0) * PPM);
  x.restore();
  // 四角 L 形加粗（真实现场四角是实线）
  x.strokeStyle = 'rgba(232,180,60,0.75)';
  x.lineWidth = 0.09 * PPM;
  const L = 0.55;
  const corners = [
    [ZONE.x0, ZONE.z0, 1, 1], [ZONE.x1, ZONE.z0, -1, 1],
    [ZONE.x0, ZONE.z1, 1, -1], [ZONE.x1, ZONE.z1, -1, -1],
  ];
  for (const [cx0, cz0, sx, sz] of corners) {
    x.beginPath();
    x.moveTo(px(cx0), pz(cz0 + sz * L));
    x.lineTo(px(cx0), pz(cz0));
    x.lineTo(px(cx0 + sx * L), pz(cz0));
    x.stroke();
  }

  /* --- 四周压暗，让视线收到中间 --- */
  const vg = x.createRadialGradient(W * 0.5, H * 0.5, H * 0.22, W * 0.5, H * 0.5, H * 0.72);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, 'rgba(0,0,0,0.55)');
  x.fillStyle = vg;
  x.fillRect(0, 0, W, H);

  /* --- 自发光层：只画走线 + 警戒线，让它们在暗环境里微微发亮 --- */
  const e = cv(W, H);
  const ex = e.getContext('2d');
  ex.fillStyle = '#000';
  ex.fillRect(0, 0, W, H);
  drawTraces(ex, true);
  ex.save();
  ex.setLineDash([0.26 * PPM, 0.14 * PPM]);
  ex.lineWidth = 0.075 * PPM;
  ex.strokeStyle = 'rgba(190,140,30,0.75)';
  ex.strokeRect(px(ZONE.x0), pz(ZONE.z0), (ZONE.x1 - ZONE.x0) * PPM, (ZONE.z1 - ZONE.z0) * PPM);
  ex.restore();
  ex.strokeStyle = 'rgba(200,150,36,0.85)';
  ex.lineWidth = 0.09 * PPM;
  for (const [cx0, cz0, sx, sz] of corners) {
    ex.beginPath();
    ex.moveTo(px(cx0), pz(cz0 + sz * L));
    ex.lineTo(px(cx0), pz(cz0));
    ex.lineTo(px(cx0 + sx * L), pz(cz0));
    ex.stroke();
  }

  return { map: tex(c), emissive: tex(e), W, H };
}

function buildFloor(parent) {
  const { map, emissive } = floorTextures();
  const g = new THREE.PlaneGeometry(FLOOR.x1 - FLOOR.x0, FLOOR.z1 - FLOOR.z0);
  g.rotateX(-Math.PI / 2);
  const m = new THREE.MeshStandardMaterial({
    map,
    emissiveMap: emissive,
    emissive: 0xffffff,
    emissiveIntensity: 1.0,
    roughness: 0.56,
    metalness: 0.16,
  });
  const mesh = new THREE.Mesh(g, m);
  mesh.name = 'LAB_地面';
  mesh.position.set((FLOOR.x0 + FLOOR.x1) / 2, -0.004, (FLOOR.z0 + FLOOR.z1) / 2);
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

/* ============================================================
 * ② 墙体：后墙 + 左墙（实体）、右墙（玻璃隔断）
 * ============================================================ */
function buildWalls(BB, BL, BM) {
  const { x0, x1, z0, H } = LAB;

  /* --- 后墙：墙面（单面，朝 +z）+ 竖向分板缝 + 踢脚 + 顶部灯槽 --- */
  BB.plane('wall', x1 - x0, H, 0, H / 2, z0);
  BB.plane('wallLow', x1 - x0, 1.05, 0, 0.525, z0 + 0.004);
  BB.box('seam', x1 - x0, 0.03, 0.03, 0, 1.06, z0 + 0.015);           // 护墙收边线
  BB.box('black', x1 - x0, 0.10, 0.05, 0, 0.05, z0 + 0.025);          // 踢脚
  for (let gx = x0 + 1.3; gx < x1 - 0.3; gx += 1.3) {                 // 1.3 m 一块墙板
    BB.box('seam', 0.022, H - 1.1, 0.018, gx, (H + 1.06) / 2, z0 + 0.009);
  }
  BB.box('glowC', x1 - x0 - 0.24, 0.035, 0.02, 0, H - 0.14, z0 + 0.012);  // 顶部灯槽
  BB.box('black', x1 - x0 - 0.20, 0.075, 0.05, 0, H - 0.10, z0 + 0.03);

  /* 后墙的两条建筑灯线：护墙收边线 + 标识带下沿，把 5 m 高的墙分层 */
  BB.box('glowC', x1 - x0 - 0.5, 0.012, 0.012, 0, 1.075, z0 + 0.028);
  BB.box('glowC', x1 - x0 - 0.5, 0.012, 0.012, 0, 3.30, z0 + 0.028);
  /* 大屏两侧的竖向灯槽（1.48 / 3.72 是屏幕 1.54~3.66 的两侧） */
  for (const gx of [1.48, 3.72]) {
    BB.box('glowC', 0.035, 1.42, 0.012, gx, 1.79, z0 + 0.028);
  }

  /* --- 左墙：同做法，转 90°（面朝 +x） --- */
  BL.plane('wall', LAB.z1 - LAB.z0, H, x0, H / 2, 0, Math.PI / 2);
  BL.plane('wallLow', LAB.z1 - LAB.z0, 1.05, x0 + 0.004, 0.525, 0, Math.PI / 2);
  BL.box('seam', 0.03, 0.03, LAB.z1 - LAB.z0, x0 + 0.015, 1.06, 0);
  BL.box('black', 0.05, 0.10, LAB.z1 - LAB.z0, x0 + 0.025, 0.05, 0);
  for (let gz = LAB.z0 + 1.3; gz < LAB.z1 - 0.3; gz += 1.3) {
    BL.box('seam', 0.018, H - 1.1, 0.022, x0 + 0.009, (H + 1.06) / 2, gz);
  }
  BL.box('glowC', 0.02, 0.035, LAB.z1 - LAB.z0 - 0.24, x0 + 0.012, H - 0.14, 0);
  BL.box('black', 0.05, 0.075, LAB.z1 - LAB.z0 - 0.20, x0 + 0.03, H - 0.10, 0);
  BL.box('glowC', 0.012, 0.012, LAB.z1 - LAB.z0 - 0.5, x0 + 0.028, 1.075, 0);
  BL.box('glowC', 0.012, 0.012, LAB.z1 - LAB.z0 - 0.5, x0 + 0.028, 3.30, 0);
  BL.box('glowC', 0.012, 1.42, 0.035, x0 + 0.028, 2.52, 2.55);       // 竖向灯槽

  /* --- 右墙：玻璃隔断（铝合金立梃 + 上下压条 + 玻璃） --- */
  const gx0 = LAB.x1;
  BM.box('alu', 0.07, H, 0.09, gx0, H / 2, LAB.z0);                  // 后角柱
  for (const zz of [-2.70, -0.15, 2.40, LAB.z1]) {
    BM.box('alu', 0.06, H, 0.06, gx0, H / 2, zz);
  }
  BM.box('alu', 0.08, 0.07, LAB.z1 - LAB.z0, gx0, 0.035, 0);         // 下压条
  BM.box('alu', 0.08, 0.07, LAB.z1 - LAB.z0, gx0, H - 0.035, 0);     // 上压条
  BM.box('alu', 0.05, 0.05, LAB.z1 - LAB.z0, gx0, 1.05, 0);          // 中横档
  BM.box('glass', 0.012, H - 0.14, LAB.z1 - LAB.z0 - 0.06, gx0, H / 2, 0);
  // 玻璃上的防撞条（磨砂横带）
  BM.box('white', 0.014, 0.10, LAB.z1 - LAB.z0 - 0.10, gx0 - 0.008, 1.45, 0);

  /* --- 前墙：玻璃幕墙（相机在 z=3.9，默认机位在它内侧，画面里看不到；
         绕到正面时才闭合，房间不会是个「没门的盒子」）。下砌 0.45 踢脚墙。 --- */
  const fz = LAB.z1;
  BM.box('wallLow', x1 - x0, 0.45, 0.14, 0, 0.225, fz);
  BM.box('alu', x1 - x0, 0.05, 0.12, 0, 0.47, fz);
  for (const fx of [x0, -1.95, 0, 1.95, x1]) {
    BM.box('alu', 0.08, H - 0.50, 0.08, fx, (H + 0.50) / 2, fz);
  }
  BM.box('alu', x1 - x0, 0.07, 0.10, 0, H - 0.06, fz);
  BM.box('glass', x1 - x0 - 0.10, H - 0.60, 0.012, 0, (H + 0.50) / 2, fz);
  /* 入口门（在右段）+ 读卡器 */
  BM.box('steel', 0.05, 2.15, 0.05, 2.28, 1.075 + 0.45, fz + 0.06);
  BM.box('steel', 0.05, 2.15, 0.05, 3.34, 1.075 + 0.45, fz + 0.06);
  BM.box('steel', 1.11, 0.05, 0.05, 2.81, 2.62, fz + 0.06);
  BM.box('black', 0.12, 0.18, 0.05, 2.20, 1.05, fz - 0.09);
  BM.box('glowG', 0.02, 0.02, 0.02, 2.20, 1.10, fz - 0.115);
}

/* ============================================================
 * ③ 明架吊顶：格栅梁 + 两道线性工位灯 + FFU + 工艺管线
 * ============================================================ */
function buildCeiling(B, BB, BL) {
  const y = LAB.H - 0.08;              // 5.02：格栅梁标高
  const { x0, x1, z0, z1 } = LAB;

  /* 主梁（沿 z）+ 次梁（沿 x） */
  for (const bx of [x0, -1.30, 1.30, x1]) {
    B.box('panel', 0.16, 0.12, z1 - z0, bx, y, 0);
  }
  for (const bz of [z0, -2.63, 0, 2.63, z1]) {
    B.box('panel', x1 - x0, 0.10, 0.14, 0, y - 0.01, bz);
  }

  /* 两道线性工位灯：吊在格栅下方 4.86 m。
     严格低于这个高度会被相机（4.78）从极度近的距离看到 —— 试过 4.30，灯体直接横穿整个画面、
     还把标识带盖掉。4.86 在相机视线之上，默认机位只留下远景里的一点点顶灯；
     把镜头放低（<4.5）或绕到侧面时，这两道灯才会完整露出来。 */
  for (const lx of [-1.30, 1.30]) {
    B.box('black', 0.13, 0.07, 9.30, lx, 4.86, 0);
    for (let i = 0; i < 7; i++) {
      const zc = -4.62 + i * 1.30 + 0.525;
      B.box('glowW', 0.085, 0.014, 1.06, lx, 4.818, zc);
    }
    /* 吊杆：每 2.6 m 一根，接到上面的格栅梁 */
    for (let gz = -3.9; gz <= 3.9; gz += 2.6) {
      B.cyl('steel', 0.012, 0.012, 0.13, 6, lx, 4.955, gz);
    }
  }

  /* FFU 风机过滤单元 ×4：四角通道上方 */
  for (const [fx, fz] of [[-2.62, -3.92], [2.62, -3.92], [-2.62, 3.92], [2.62, 3.92]]) {
    B.box('white', 1.16, 0.09, 0.76, fx, y - 0.06, fz);
    B.box('black', 1.06, 0.02, 0.66, fx, y - 0.115, fz);
    B.box('glowC', 0.05, 0.012, 0.05, fx + 0.53, y - 0.118, fz + 0.33);
  }

  /* 后墙顶部的工艺排风管 + 桥架（在标识带 4.13 之上）—— 归后墙总成，跟着一起隐藏 */
  BB.cyl('steel', 0.055, 0.055, 7.4, 12, 0, 4.38, LAB.z0 + 0.20, 'x');
  for (let gx = -3.2; gx <= 3.3; gx += 1.3) {
    BB.box('steel', 0.05, 0.10, 0.05, gx, 4.45, LAB.z0 + 0.20);
  }
  BB.box('panel', 6.6, 0.05, 0.30, -0.4, 4.52, LAB.z0 + 0.40);        // 电缆桥架
  for (let gx = -3.4; gx <= 2.9; gx += 1.4) {
    BB.box('steel', 0.03, 0.12, 0.03, gx, 4.585, LAB.z0 + 0.40);
  }

  /* 左墙上的两条竖向桥架（从吊顶落到配电柜）—— 归左墙总成 */
  BL.box('panel', 0.10, 3.9, 0.16, LAB.x0 + 0.06, 3.05, 1.10);
  BL.cyl('steel', 0.035, 0.035, 3.9, 10, LAB.x0 + 0.10, 3.05, 2.05);
}

/* ============================================================
 * ④ 后墙：设备标识带 + 制程数据大屏 + 实验台
 * ============================================================ */
function signTexture() {
  const c = cv(1500, 250);
  const x = c.getContext('2d');
  x.fillStyle = '#070f16';
  x.fillRect(0, 0, 1500, 250);

  /* 左侧徽标：六边形 + 芯片引脚 */
  x.translate(96, 125);
  x.strokeStyle = '#39d7f2';
  x.lineWidth = 5;
  x.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = Math.PI / 3 * i - Math.PI / 6;
    const px = Math.cos(a) * 46, py = Math.sin(a) * 46;
    i ? x.lineTo(px, py) : x.moveTo(px, py);
  }
  x.closePath();
  x.stroke();
  x.fillStyle = 'rgba(57,215,242,0.16)';
  x.fill();
  x.fillStyle = '#8ef0ff';
  x.fillRect(-13, -13, 26, 26);
  x.strokeStyle = 'rgba(142,240,255,0.75)';
  x.lineWidth = 2.5;
  for (let i = -1; i <= 1; i++) {
    x.beginPath(); x.moveTo(-22, i * 9); x.lineTo(-30, i * 9); x.stroke();
    x.beginPath(); x.moveTo(22, i * 9); x.lineTo(30, i * 9); x.stroke();
    x.beginPath(); x.moveTo(i * 9, -22); x.lineTo(i * 9, -30); x.stroke();
    x.beginPath(); x.moveTo(i * 9, 22); x.lineTo(i * 9, 30); x.stroke();
  }
  x.setTransform(1, 0, 0, 1, 0, 0);

  /* 主标题（标识带收窄到 2.95 m 之后，字要跟着放大，默认机位下才撑得住） */
  x.textBaseline = 'middle';
  x.fillStyle = '#eaf7ff';
  x.font = '700 84px "Microsoft YaHei UI","Microsoft YaHei","PingFang SC",sans-serif';
  x.fillText('芯片散热器 · 制程实验室', 186, 98);
  x.fillStyle = 'rgba(57,215,242,0.92)';
  x.font = '500 28px "Consolas","Microsoft YaHei",monospace';
  x.fillText('CHIP THERMAL PROCESSING LAB  ·  芯片处理科学研究所', 190, 172);
  /* 洁净等级挪到第二行右侧（第一行被标题占满） */
  x.textAlign = 'right';
  x.fillStyle = 'rgba(200,230,245,0.62)';
  x.font = '600 26px "Consolas",monospace';
  x.fillText('ISO CLASS 1000  ·  UNIT A-01', 1462, 172);
  x.fillStyle = 'rgba(160,200,220,0.30)';
  x.fillRect(186, 208, 1276, 2);

  return tex(c);
}

function dashTexture() {
  const W = 1024, H = 620;
  const c = cv(W, H);
  const x = c.getContext('2d');

  /* 背景 */
  const bg = x.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#08181f');
  bg.addColorStop(1, '#040b10');
  x.fillStyle = bg;
  x.fillRect(0, 0, W, H);

  /* 网格 */
  x.strokeStyle = 'rgba(56,189,248,0.055)';
  x.lineWidth = 1;
  for (let i = 0; i <= W; i += 32) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, H); x.stroke(); }
  for (let i = 0; i <= H; i += 32) { x.beginPath(); x.moveTo(0, i); x.lineTo(W, i); x.stroke(); }

  /* 标题栏 */
  x.fillStyle = 'rgba(10,26,36,0.9)';
  x.fillRect(0, 0, W, 56);
  x.fillStyle = '#00465a';
  x.fillRect(0, 55, W, 2);
  x.fillStyle = '#8ef0ff';
  x.font = '700 26px "Consolas",monospace';
  x.fillText('THERMAL PROCESS MONITOR', 26, 37);
  x.textAlign = 'right';
  x.fillStyle = '#4be08c';
  x.font = '600 20px "Consolas",monospace';
  x.fillText('● LIVE', W - 26, 36);
  /* 右上角时间 */
  x.fillStyle = 'rgba(160,205,225,0.6)';
  x.font = '500 17px "Consolas",monospace';
  x.fillText('2026-11-29  21:08', W - 108, 36);
  x.textAlign = 'left';

  /* 三个 KPI */
  const kpis = [['良率 YIELD', '99.2%', '#3fe08c'], ['节拍 CYCLE', '28.5 s', '#8ef0ff'], ['在制 WIP', '12 pcs', '#ffc247']];
  kpis.forEach(([k, v, col], i) => {
    const bx = 26 + i * 232;
    x.fillStyle = 'rgba(14,36,48,0.85)';
    x.fillRect(bx, 74, 210, 96);
    x.strokeStyle = 'rgba(56,189,248,0.18)';
    x.strokeRect(bx + 0.5, 74.5, 209, 95);
    x.fillStyle = 'rgba(150,195,215,0.75)';
    x.font = '500 16px "Consolas",monospace';
    x.fillText(k, bx + 16, 100);
    x.fillStyle = col;
    x.font = '700 38px "Consolas",monospace';
    x.fillText(v, bx + 16, 146);
  });

  /* 左：温度曲线 */
  x.fillStyle = 'rgba(150,195,215,0.7)';
  x.font = '500 15px "Consolas",monospace';
  x.fillText('BOND TEMP / °C', 30, 205);
  const gx0 = 30, gy0 = 222, gw = 560, gh = 250;
  x.strokeStyle = 'rgba(56,189,248,0.14)';
  x.strokeRect(gx0, gy0, gw, gh);
  for (let i = 1; i < 4; i++) {
    x.beginPath(); x.moveTo(gx0, gy0 + gh / 4 * i); x.lineTo(gx0 + gw, gy0 + gh / 4 * i); x.stroke();
  }
  // 曲线
  const pts = [];
  for (let i = 0; i <= 90; i++) {
    const t = i / 90;
    const v = 0.42 + Math.sin(t * 12) * 0.10 + Math.sin(t * 3.1) * 0.16 + t * 0.10;
    pts.push([gx0 + t * gw, gy0 + gh - v * gh]);
  }
  const area = x.createLinearGradient(0, gy0, 0, gy0 + gh);
  area.addColorStop(0, 'rgba(57,215,242,0.35)');
  area.addColorStop(1, 'rgba(57,215,242,0.02)');
  x.beginPath();
  x.moveTo(pts[0][0], gy0 + gh);
  for (const p of pts) x.lineTo(p[0], p[1]);
  x.lineTo(gx0 + gw, gy0 + gh);
  x.closePath();
  x.fillStyle = area;
  x.fill();
  x.beginPath();
  x.moveTo(pts[0][0], pts[0][1]);
  for (const p of pts) x.lineTo(p[0], p[1]);
  x.strokeStyle = '#5fe4ff';
  x.lineWidth = 2.4;
  x.shadowColor = 'rgba(95,228,255,0.8)';
  x.shadowBlur = 8;
  x.stroke();
  x.shadowBlur = 0;
  x.lineWidth = 1;
  // 目标线
  x.save();
  x.setLineDash([6, 6]);
  x.strokeStyle = 'rgba(255,194,71,0.55)';
  x.beginPath(); x.moveTo(gx0, gy0 + gh * 0.32); x.lineTo(gx0 + gw, gy0 + gh * 0.32); x.stroke();
  x.restore();

  /* 右上：工位状态 */
  const rows = [
    ['01 上料 LOAD', 'RUN', '#3fe08c'],
    ['02 点胶 DISPENSE', 'RUN', '#3fe08c'],
    ['03 贴装 BOND', 'RUN', '#3fe08c'],
    ['04 检测 INSPECT', 'WAIT', '#ffc247'],
    ['05 下料 UNLOAD', 'IDLE', '#5b7183'],
  ];
  x.fillStyle = 'rgba(150,195,215,0.7)';
  x.font = '500 15px "Consolas",monospace';
  x.fillText('STATION STATUS', 622, 205);
  rows.forEach((r, i) => {
    const ry = 222 + i * 30;
    x.fillStyle = 'rgba(140,180,200,0.85)';
    x.font = '500 16px "Consolas",monospace';
    x.fillText(r[0], 624, ry + 12);
    x.fillStyle = r[2];
    x.beginPath(); x.arc(946, ry + 7, 5, 0, Math.PI * 2); x.fill();
    x.fillStyle = r[2];
    x.font = '600 13px "Consolas",monospace';
    x.fillText(r[1], 960, ry + 12);
  });

  /* 右下：晶圆图（8×8 芯片阵列） */
  x.fillStyle = 'rgba(150,195,215,0.7)';
  x.font = '500 15px "Consolas",monospace';
  x.fillText('DIE MAP', 622, 405);
  const dr = rng(777);
  for (let iy = 0; iy < 6; iy++) {
    for (let ix = 0; ix < 12; ix++) {
      const r = dr();
      x.fillStyle = r > 0.94 ? 'rgba(255,120,100,0.85)' : r > 0.86 ? 'rgba(255,194,71,0.75)' : 'rgba(63,224,140,0.5)';
      x.fillRect(624 + ix * 32, 420 + iy * 26, 27, 21);
    }
  }

  /* 底部滚动条 */
  x.fillStyle = 'rgba(8,20,28,0.95)';
  x.fillRect(0, H - 40, W, 40);
  x.fillStyle = 'rgba(120,170,195,0.55)';
  x.font = '500 15px "Consolas",monospace';
  x.fillText('MO-20261129-0147   ·   散热基板 HS-1200   ·   治具 JT-04   ·   环境 23.0 °C / 45 %RH   ·   洁净度 850 /ft³', 26, H - 15);

  return tex(c);
}

function buildBackWall(B, parent) {
  const z = LAB.z0;

  /* --- 标识带：背板 + 发光字 ---
     位置是**量着界面排的**：默认机位下整幅画 1046×720（stage 252,52），
     右上角压着「视觉识别」面板 206×199（x 1078~1284）。原先把标识带放在 x −2.71~1.47，
     投影到屏幕是 842~1207，右边 35% 被那块面板盖掉、标题只剩「芯片散热器·制程实」。
     现在收窄到 2.95 m、中心 −2.00（world x −3.475~−0.525 → 屏幕 775~1032），完整避开面板。 */
  B.box('black', 3.70, 0.68, 0.05, -2.00, 3.70, z + 0.03);
  B.box('panel', 3.60, 0.02, 0.02, -2.00, 3.34, z + 0.055);
  B.box('glowC', 3.60, 0.012, 0.012, -2.00, 4.06, z + 0.058);
  const sg = new THREE.PlaneGeometry(3.55, 0.592);
  const sm = new THREE.Mesh(sg, new THREE.MeshBasicMaterial({
    map: signTexture(), transparent: true, toneMapped: false, depthWrite: false,
  }));
  sm.name = 'LAB_标识';
  sm.position.set(-2.00, 3.70, z + 0.058);
  parent.add(sm);
  /* 标识的背光（墙上一圈淡青光） */
  B.box('black', 3.76, 0.02, 0.02, -2.00, 3.31, z + 0.06);

  /* --- 制程数据大屏 --- */
  /* 三层必须严格排开（初版把内衬板做到 −5.158，比屏幕 −5.160 还靠前 2 mm，
     整块屏被内衬挡住，远看就是一块黑板）：外框 → 内衬 → 发光面，逐层 +7 mm。 */
  B.box('black', 2.12, 1.36, 0.07, 2.60, 1.79, z + 0.040);
  B.box('seam', 2.02, 1.26, 0.012, 2.60, 1.79, z + 0.072);
  const dg = new THREE.PlaneGeometry(1.96, 1.20);
  const dm = new THREE.Mesh(dg, new THREE.MeshBasicMaterial({
    map: dashTexture(), toneMapped: false,
  }));
  dm.name = 'LAB_大屏';
  dm.position.set(2.60, 1.79, z + 0.086);
  parent.add(dm);
  /* 屏幕在墙上的溢光 */
  B.box('glowC', 2.24, 0.008, 0.008, 2.60, 1.10, z + 0.075);

  /* --- 洁净区标识牌（贴图，不要留一块白板） --- */
  B.box('black', 0.54, 0.34, 0.03, 3.55, 3.42, z + 0.02);
  const zt = new THREE.Mesh(
    new THREE.PlaneGeometry(0.50, 0.30),
    new THREE.MeshBasicMaterial({ map: zoneTexture(), toneMapped: false })
  );
  zt.position.set(3.55, 3.42, z + 0.038);
  parent.add(zt);

  /* --- 实验台（后墙左段） --- */
  const bx = -2.60, bz = z + 0.38;                 // 台面中心
  B.box('steel', 2.00, 0.055, 0.72, bx, 0.925, bz);          // 台面
  B.box('panel', 1.94, 0.82, 0.66, bx, 0.47, bz);            // 柜体
  for (let i = 0; i < 3; i++) {                               // 三个抽屉
    B.box('seam', 0.60, 0.22, 0.02, bx - 0.63 + i * 0.64, 0.72, bz + 0.34);
    B.box('alu', 0.18, 0.018, 0.03, bx - 0.63 + i * 0.64, 0.72, bz + 0.36);
  }
  B.box('black', 2.02, 0.04, 0.06, bx, 0.885, bz + 0.34);     // 台面下沿
  /* 显示器 */
  B.box('black', 0.26, 0.02, 0.18, bx + 0.52, 0.965, bz - 0.10);
  B.box('alu', 0.05, 0.30, 0.05, bx + 0.52, 1.11, bz - 0.10);
  B.box('black', 0.64, 0.40, 0.04, bx + 0.52, 1.42, bz - 0.10);
  const mon = new THREE.Mesh(
    new THREE.PlaneGeometry(0.585, 0.345),
    new THREE.MeshBasicMaterial({ map: monTexture(), toneMapped: false })
  );
  mon.position.set(bx + 0.52, 1.42, bz - 0.075);
  parent.add(mon);
  /* 台面上的芯片料盘（三层堆叠）+ 检测仪 */
  for (let i = 0; i < 3; i++) {
    B.box('black', 0.34, 0.055, 0.26, bx - 0.72, 0.98 + i * 0.062, bz + 0.02);
    B.box('glowC', 0.28, 0.006, 0.20, bx - 0.72, 1.012 + i * 0.062, bz + 0.02);
  }
  B.box('panel', 0.30, 0.26, 0.26, bx - 0.24, 1.08, bz + 0.04);
  B.cyl('steel', 0.045, 0.045, 0.22, 12, bx - 0.24, 1.28, bz + 0.10);
  B.cyl('black', 0.055, 0.055, 0.04, 12, bx - 0.24, 1.40, bz + 0.10);
  B.box('glowG', 0.03, 0.012, 0.012, bx - 0.36, 1.10, bz + 0.18);

  /* --- 台面上方的排风罩（点胶/固化会挥发，台面上必须有局部排风） --- */
  const hz = bz - 0.06, hw = 1.86, hd = 0.60, hy0 = 1.72, hy1 = 2.26;
  B.box('panel', hw, 0.06, hd, bx, hy1, hz);                      // 顶板
  B.box('panel', 0.05, hy1 - hy0, hd, bx - hw / 2, (hy0 + hy1) / 2, hz);
  B.box('panel', 0.05, hy1 - hy0, hd, bx + hw / 2, (hy0 + hy1) / 2, hz);
  B.box('panel', hw, 0.10, 0.04, bx, hy0 + 0.05, hz + hd / 2 - 0.02);  // 前下沿挡板
  B.box('black', hw - 0.12, hy1 - hy0 - 0.14, hd - 0.08, bx, (hy0 + hy1) / 2 + 0.02, hz - 0.03);
  B.box('glowW', hw - 0.24, 0.012, 0.03, bx, hy1 - 0.055, hz + 0.16);  // 罩内工作灯
  /* 风管口：只在罩顶留一段短接管（原来一路升到吊顶，会正好穿过标识带）。
     罩子本身做成「排风走夹墙」的样子，视觉上不缺口。 */
  B.box('steel', 0.26, 0.22, 0.26, bx - 0.78, 2.37, hz - 0.14);
  B.box('steel', 0.20, 0.06, 0.20, bx - 0.78, 2.50, hz - 0.14);

  /* --- 台面上方的标牌灯箱（洁净着装要求）：放在标识带正下方，避免打架 --- */
  B.box('black', 0.86, 0.52, 0.05, bx + 0.42, 3.00, z + 0.03);
  const nt = new THREE.Mesh(
    new THREE.PlaneGeometry(0.80, 0.46),
    new THREE.MeshBasicMaterial({ map: noticeTexture(), toneMapped: false })
  );
  nt.position.set(bx + 0.42, 3.00, z + 0.062);
  parent.add(nt);
}

function zoneTexture() {
  const c = cv(512, 308);
  const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 0, 308);
  g.addColorStop(0, '#0f2632');
  g.addColorStop(1, '#081520');
  x.fillStyle = g;
  x.fillRect(0, 0, 512, 308);
  x.strokeStyle = 'rgba(57,215,242,0.55)';
  x.lineWidth = 4;
  x.strokeRect(8, 8, 496, 292);
  x.fillStyle = '#e8f7ff';
  x.font = '700 62px "Microsoft YaHei",sans-serif';
  x.fillText('洁净区', 40, 110);
  x.fillStyle = 'rgba(57,215,242,0.95)';
  x.font = '600 30px "Consolas",monospace';
  x.fillText('CLEAN ZONE', 40, 158);
  x.fillStyle = 'rgba(215,238,248,0.85)';
  x.font = '500 30px "Microsoft YaHei",sans-serif';
  x.fillText('ISO 1000 · 23 °C / 45 %RH', 40, 224);
  x.fillStyle = '#3fe08c';
  x.beginPath();
  x.arc(432, 214, 12, 0, Math.PI * 2);
  x.fill();
  return tex(c);
}

function noticeTexture() {
  const c = cv(512, 300);
  const x = c.getContext('2d');
  x.fillStyle = '#0a1a22';
  x.fillRect(0, 0, 512, 300);
  x.fillStyle = '#39d7f2';
  x.fillRect(0, 0, 512, 6);
  x.fillStyle = '#e8f7ff';
  x.font = '700 34px "Microsoft YaHei",sans-serif';
  x.fillText('洁净区 · 着装要求', 26, 58);
  x.fillStyle = 'rgba(120,200,225,0.65)';
  x.font = '500 17px "Consolas",monospace';
  x.fillText('CLEAN AREA  ·  DRESS CODE', 26, 86);

  const items = ['防静电服 / ESD SUIT', '无尘手套 / GLOVES', '口罩与发帽 / MASK & CAP', '防静电鞋 / ESD SHOES'];
  items.forEach((s, i) => {
    const y = 124 + i * 38;
    x.fillStyle = 'rgba(63,224,140,0.9)';
    x.beginPath();
    x.arc(36, y - 6, 6, 0, Math.PI * 2);
    x.fill();
    x.fillStyle = 'rgba(215,238,248,0.9)';
    x.font = '500 21px "Microsoft YaHei",sans-serif';
    x.fillText(s, 56, y);
  });
  x.strokeStyle = 'rgba(57,215,242,0.35)';
  x.strokeRect(12.5, 12.5, 487, 275);
  return tex(c);
}

function monTexture() {
  const c = cv(512, 300);
  const x = c.getContext('2d');
  x.fillStyle = '#061118';
  x.fillRect(0, 0, 512, 300);
  x.strokeStyle = 'rgba(56,189,248,0.10)';
  for (let i = 0; i < 512; i += 26) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, 300); x.stroke(); }
  x.fillStyle = '#8ef0ff';
  x.font = '700 22px "Consolas",monospace';
  x.fillText('DIE INSPECT', 20, 34);
  x.fillStyle = 'rgba(160,205,225,0.7)';
  x.font = '500 14px "Consolas",monospace';
  x.fillText('CH-0421  ·  OK', 20, 58);
  x.fillStyle = 'rgba(63,224,140,0.55)';
  for (let iy = 0; iy < 7; iy++) {
    for (let ix = 0; ix < 10; ix++) x.fillRect(22 + ix * 46, 78 + iy * 26, 40, 21);
  }
  x.strokeStyle = '#ffc247';
  x.lineWidth = 2;
  x.strokeRect(22 + 4 * 46, 78 + 2 * 26, 40, 21);
  return tex(c);
}

/* ============================================================
 * ⑤ 左墙：芯片料架 + 特气柜 + 配电柜 + 工艺流程看板 + 安全出口
 * ============================================================ */
function buildLeftWall(B, parent) {
  const xw = LAB.x0;

  /* --- 芯片料架（4 层，放晶圆盒/料盘） --- */
  const sZ = -3.62, sW = 1.80, sD = 0.46, sH = 2.10;
  for (const dz of [-sW / 2, sW / 2]) {
    for (const dx of [0.05, sD - 0.05]) {
      B.box('alu', 0.04, sH, 0.04, xw + dx, sH / 2, sZ + dz);
    }
  }
  for (let i = 0; i < 4; i++) {
    const y = 0.14 + i * 0.60;
    B.box('steel', sD, 0.035, sW, xw + sD / 2, y, sZ);
    B.box('glowC', 0.012, 0.010, sW - 0.12, xw + sD - 0.02, y + 0.024, sZ);
    /* 货位上的料盘 */
    for (let j = 0; j < 3; j++) {
      const zc = sZ - 0.58 + j * 0.58;
      B.box('black', 0.30, 0.07, 0.26, xw + 0.24, y + 0.052, zc);
      B.box('glowC', 0.24, 0.005, 0.20, xw + 0.24, y + 0.09, zc);
    }
  }
  /* 架顶标识 */
  B.box('black', 0.26, 0.10, 1.10, xw + 0.13, 2.20, sZ);

  /* --- 特气柜（N₂ / Ar，双瓶） --- */
  const gZ = -1.15, gW = 0.86, gD = 0.56, gH = 1.92;
  B.box('panel', gD, gH, gW, xw + gD / 2, gH / 2, gZ);
  B.box('black', gD + 0.02, 0.10, gW + 0.02, xw + gD / 2, gH - 0.05, gZ);
  /* 正面做成玻璃门：先挖不了洞，直接用一块玻璃贴在柜面前 + 边框 */
  B.box('glass', 0.012, gH - 0.36, gW - 0.14, xw + gD + 0.006, gH / 2 - 0.02, gZ);
  B.box('alu', 0.03, 0.045, gW, xw + gD + 0.01, gH - 0.14, gZ);
  B.box('alu', 0.03, 0.045, gW, xw + gD + 0.01, 0.20, gZ);
  B.box('alu', 0.03, gH - 0.30, 0.045, xw + gD + 0.01, gH / 2 - 0.02, gZ - gW / 2 + 0.03);
  B.box('alu', 0.03, gH - 0.30, 0.045, xw + gD + 0.01, gH / 2 - 0.02, gZ + gW / 2 - 0.03);
  /* 两只气瓶（玻璃里能看见） */
  for (const dz of [-0.20, 0.20]) {
    B.cyl('steel', 0.13, 0.13, 1.22, 16, xw + gD / 2, 0.73, gZ + dz);
    B.cyl('alu', 0.045, 0.045, 0.14, 10, xw + gD / 2, 1.41, gZ + dz);
    B.box('glowG', 0.04, 0.05, 0.04, xw + gD - 0.06, 1.52, gZ + dz);
  }
  /* 柜门上的压力表 + 标签 */
  B.cyl('white', 0.055, 0.055, 0.02, 14, xw + gD + 0.02, 1.34, gZ - 0.16, 'x');
  B.box('black', 0.008, 0.12, gW - 0.16, xw + gD + 0.016, 1.66, gZ);

  /* --- 配电柜（带指示灯） --- */
  const cZ = 1.10, cW = 1.05, cD = 0.40, cH = 1.95;
  B.box('panel', cD, cH, cW, xw + cD / 2, cH / 2, cZ);
  B.box('seam', 0.02, cH - 0.10, cW - 0.08, xw + cD - 0.005, cH / 2, cZ);
  B.box('alu', 0.03, 0.06, 0.05, xw + cD - 0.01, 1.05, cZ + cW / 2 - 0.10);
  const ledCols = ['glowG', 'glowG', 'glowC', 'glowG', 'glowR', 'glowC'];
  for (let i = 0; i < 6; i++) {
    B.box(ledCols[i], 0.012, 0.045, 0.045, xw + cD - 0.008, 1.55 - i * 0.09, cZ - 0.30);
  }
  B.box('black', 0.008, 0.16, cW - 0.20, xw + cD - 0.006, 1.78, cZ);

  /* --- 工艺流程看板 --- */
  const bZ = 3.30, bW = 1.42, bH = 0.84;
  B.box('black', 0.05, bH + 0.06, bW + 0.06, xw + 0.025, 2.10, bZ);
  const board = new THREE.Mesh(
    new THREE.PlaneGeometry(bW, bH),
    new THREE.MeshBasicMaterial({ map: flowTexture(), toneMapped: false })
  );
  board.rotation.y = Math.PI / 2;
  board.position.set(xw + 0.055, 2.10, bZ);
  parent.add(board);

  /* --- 安全出口门（左墙前段） --- */
  const dZ = 4.55, dW = 1.02, dH = 2.16;
  B.box('panel', 0.06, dH + 0.10, dW + 0.14, xw + 0.03, (dH + 0.10) / 2, dZ);
  B.box('seam', 0.03, dH, dW, xw + 0.065, dH / 2, dZ);
  B.box('glass', 0.012, 0.62, 0.44, xw + 0.075, 1.58, dZ);
  B.box('alu', 0.05, 0.03, 0.22, xw + 0.09, 1.05, dZ + 0.36);
  B.box('glowG', 0.02, 0.16, 0.30, xw + 0.06, 2.34, dZ);          // 安全出口灯
}

function flowTexture() {
  const c = cv(1024, 600);
  const x = c.getContext('2d');
  x.fillStyle = '#07121a';
  x.fillRect(0, 0, 1024, 600);
  x.strokeStyle = 'rgba(56,189,248,0.10)';
  x.lineWidth = 1;
  for (let i = 0; i < 1024; i += 34) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, 600); x.stroke(); }
  for (let i = 0; i < 600; i += 34) { x.beginPath(); x.moveTo(0, i); x.lineTo(1024, i); x.stroke(); }

  x.fillStyle = '#8ef0ff';
  x.font = '700 30px "Consolas","Microsoft YaHei",monospace';
  x.fillText('PROCESS FLOW', 34, 52);
  x.fillStyle = 'rgba(150,195,215,0.7)';
  x.font = '500 20px "Microsoft YaHei",sans-serif';
  x.fillText('芯片散热器 · 工艺流程', 34, 84);
  x.fillStyle = 'rgba(57,215,242,0.35)';
  x.fillRect(34, 100, 956, 2);

  const steps = [
    ['上料', 'LOAD'], ['点胶', 'DISPENSE'], ['贴装', 'BOND'],
    ['固化', 'CURE'], ['检测', 'INSPECT'], ['下料', 'UNLOAD'],
  ];
  steps.forEach(([cn, en], i) => {
    const bx = 42 + i * 158, by = 150, bw = 132, bh = 132;
    const on = i < 3;
    x.fillStyle = on ? 'rgba(20,60,76,0.9)' : 'rgba(16,30,40,0.9)';
    x.fillRect(bx, by, bw, bh);
    x.strokeStyle = on ? 'rgba(57,215,242,0.85)' : 'rgba(90,130,150,0.35)';
    x.lineWidth = 2;
    x.strokeRect(bx + 1, by + 1, bw - 2, bh - 2);
    x.fillStyle = on ? '#d8f4ff' : 'rgba(190,215,230,0.6)';
    x.font = '700 34px "Microsoft YaHei",sans-serif';
    x.textAlign = 'center';
    x.fillText(cn, bx + bw / 2, by + 62);
    x.fillStyle = on ? 'rgba(57,215,242,0.9)' : 'rgba(120,160,180,0.5)';
    x.font = '500 16px "Consolas",monospace';
    x.fillText(en, bx + bw / 2, by + 96);
    x.textAlign = 'left';
    if (i < 5) {
      x.strokeStyle = 'rgba(57,215,242,0.45)';
      x.lineWidth = 2;
      x.beginPath();
      x.moveTo(bx + bw + 4, by + bh / 2);
      x.lineTo(bx + bw + 22, by + bh / 2);
      x.stroke();
      x.beginPath();
      x.moveTo(bx + bw + 16, by + bh / 2 - 6);
      x.lineTo(bx + bw + 24, by + bh / 2);
      x.lineTo(bx + bw + 16, by + bh / 2 + 6);
      x.stroke();
    }
  });

  /* 下方工艺参数 */
  const params = [['贴装温度', '185 °C'], ['点胶压力', '0.42 MPa'], ['固化时间', '90 s'], ['洁净等级', 'ISO 1000']];
  params.forEach(([k, v], i) => {
    const bx = 42 + i * 246;
    x.fillStyle = 'rgba(12,28,38,0.9)';
    x.fillRect(bx, 330, 220, 84);
    x.strokeStyle = 'rgba(56,189,248,0.18)';
    x.strokeRect(bx + 0.5, 330.5, 219, 83);
    x.fillStyle = 'rgba(150,195,215,0.7)';
    x.font = '500 18px "Microsoft YaHei",sans-serif';
    x.fillText(k, bx + 16, 360);
    x.fillStyle = '#8ef0ff';
    x.font = '700 28px "Consolas",monospace';
    x.fillText(v, bx + 16, 396);
  });

  x.fillStyle = 'rgba(130,175,195,0.45)';
  x.font = '500 17px "Consolas",monospace';
  x.fillText('DOC. L2150-PF-03   REV.C   ·   芯片处理科学研究所', 42, 480);
  return tex(c);
}

/* ============================================================
 * ⑥ 地面：芯片转运料车（放在右后角，避开机身与相机主视线）
 * ============================================================ */
function buildCart(B, cx, cz) {
  for (const [dx, dz] of [[-0.30, -0.20], [0.30, -0.20], [-0.30, 0.20], [0.30, 0.20]]) {
    B.box('alu', 0.035, 0.76, 0.035, cx + dx, 0.38, cz + dz);
    B.sphere('rubber', 0.05, cx + dx, 0.055, cz + dz);
  }
  B.box('steel', 0.72, 0.03, 0.50, cx, 0.74, cz);
  B.box('steel', 0.72, 0.03, 0.50, cx, 0.30, cz);
  B.box('alu', 0.035, 0.045, 0.50, cx, 0.76, cz - 0.02);
  for (const dz of [-0.12, 0.12]) {
    B.box('black', 0.30, 0.10, 0.20, cx - 0.14, 0.81, cz + dz);
    B.box('glowC', 0.24, 0.006, 0.15, cx - 0.14, 0.865, cz + dz);
  }
  B.box('black', 0.24, 0.09, 0.24, cx + 0.20, 0.805, cz);
  B.cyl('alu', 0.018, 0.018, 0.42, 8, cx + 0.38, 1.02, cz, 'y');
  B.box('glowG', 0.03, 0.02, 0.03, cx + 0.38, 1.24, cz);
}

/* ============================================================
 * 入口
 * ============================================================ */
export function buildLabScene(viewer) {
  const group = new THREE.Group();
  group.name = 'LAB_芯片散热器制程实验室';
  viewer.scene.add(group);

  /* 三套几何桶：左墙总成 / 后墙总成 / 其余。
     为什么要分开 —— 相机绕到墙外时，如果只把墙面藏掉，墙上那些挂件（标识背板、
     大屏外框、实验台、料架）的**背面**会一片片悬在半空，比看一堵墙还糟。
     所以按「墙 + 它上面所有东西」成组，整组一起隐藏，得到干净的剖视。 */
  const BM = Bucket();     // 地面/玻璃隔断/前墙/料车（常显）
  const BB = Bucket();     // 后墙总成
  const BL = Bucket();     // 左墙总成
  const BC = Bucket();     // 吊顶总成（相机升到吊顶以上时隐藏，俯视即平面布局）
  const gBack = new THREE.Group(); gBack.name = 'LAB_后墙总成'; group.add(gBack);
  const gLeft = new THREE.Group(); gLeft.name = 'LAB_左墙总成'; group.add(gLeft);
  const gCeil = new THREE.Group(); gCeil.name = 'LAB_吊顶总成'; group.add(gCeil);

  /* 室内补光：吊顶下四盏点光（不投影、不改变主光方向），
     只负责把墙面/地面从「黑盒子」里拉出来 —— 强度按 3 m 处 ≈2.4 反算，
     与场景原有的主平行光 2.4 同量级，设备本身的受光关系不会被改写。 */
  for (const lz of [-4.2, -1.4, 1.4, 4.2]) {
    const pl = new THREE.PointLight(0xbedcff, 22, 14, 2);
    pl.position.set(0, LAB.H - 0.55, lz);
    group.add(pl);
  }

  const floor = buildFloor(group);
  buildWalls(BB, BL, BM);
  buildCeiling(BC, BB, BL);
  buildBackWall(BB, gBack);
  buildLeftWall(BL, gLeft);
  buildCart(BM, 3.02, -3.72);      // 右后：来料/成品转运车
  buildCart(BM, -2.98, 3.62);      // 左前：待检料车（补前场的空）

  const meshes = [...BM.flush(group), ...BB.flush(gBack), ...BL.flush(gLeft), ...BC.flush(gCeil)];

  /* 剖视：相机在哪一侧，就把那一侧的整堵墙（连同挂件）藏掉；
     升到吊顶以上时，吊顶也整组藏掉（俯视就是一张干净的平面布局）。
     默认机位 (+x,+z, y=4.78) 两面墙和吊顶都在，画面与不动之前一致。 */
  const cam = viewer.camera;
  const tick = () => {
    gBack.visible = cam.position.z > LAB.z0 + 0.05;
    gLeft.visible = cam.position.x > LAB.x0 + 0.05;
    gCeil.visible = cam.position.y < LAB.H - 0.15;
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);

  /* 原来的无限网格与扫描环：网格藏掉（地面已有真实地坪），
     扫描环收进房间内当「数字孪生扫描区」 */
  if (viewer.grid) viewer.grid.visible = false;
  if (viewer.ring) {
    viewer.ring.scale.setScalar(3.62 / 4.17);
    viewer.ring.material.opacity = 0.18;
  }

  console.log('[Twin] 实验室场景装配完成：房间 7.8 × 10.5 × ' + LAB.H.toFixed(2) +
    ' m，' + meshes.length + ' 个合批网格');
  return { group, meshes, floor, LAB, gBack, gLeft };
}
