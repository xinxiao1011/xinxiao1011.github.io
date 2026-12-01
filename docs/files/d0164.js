import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/* ===========================================================================
 * 恒温科技产教融合中心 —— 第 147 轮建立（原 3D 场景：康田·凯旋国际）
 * ===========================================================================
 *
 * 【零】楼名（第 165 轮改）
 *
 *   顶楼发光字原为「康田 · 凯旋国际 / KANGTIAN KAIXUAN INTERNATIONAL」，
 *   那是本场景几何的取材对象（重庆渝北真实写字楼）。现在这座楼在项目里
 *   是芯片工作台的产教融合实训基地，牌子改为「恒温科技产教融合中心 /
 *   HENGWEN TECH · INDUSTRY-EDUCATION INTEGRATION CENTER」。
 *   只动招牌贴图与图层命名，体量、立面、材质一律不动 —— 楼还是那栋楼。
 *
 * 【一】这栋楼是什么（公开资料，用于定尺寸）
 *
 *   项目全名「康田·凯旋国际」，渝北区新牌坊佳园路 2 号，2013 年竣工，
 *   重庆康田置业开发，LEED 金级认证的 5A 甲级写字楼。公开参数：
 *     · 由**南、北两栋**塔楼组成，外立面「设计参考凯旋门的造型」；
 *     · 地上 20 层、地下 3 层，**标准层高 4.0 m**，标准层面积约 1800 m²；
 *     · **大堂挑高 18 m**，22 部高速电梯；
 *     · 总建面约 11 万 m²，占地 15123 m²，容积率 5，绿化率 30%；
 *     · 幕墙为 **LOW-E 玻璃**（透光率高、反射率低）；
 *     · 「层层空中花园」+ 屋顶花园。
 *
 *   由「标准层 1800 m²」反推单塔平面：取 42 × 43 m = 1806 m²，正好合上。
 *   20 层 × 4.2 m ≈ 84 m —— 与照片里「两塔宽高比约 1.1 : 1」对得上
 *   （两塔总宽 106 m，总高 84 m）。
 *
 * 【二】造型拆解（用户给的照片 + 三处检索结果交叉确认）
 *
 *   ① 两栋**独立**塔楼，平面 42 × 43 m，净距 22 m —— 中间那道竖缝就是
 *      「凯旋门」的意象：两塔为柱、中间是通透的门洞。照片里两塔顶部之间
 *      **能看到天空**，所以**不做连桥**（与常见效果图里那种「门楣」不同，
 *      以用户给的照片为准）。
 *   ② 立面是**超密竖向鳍片**：照片上正面宽约 55~60 根，按 42 m 反推间距
 *      0.70 m（实际应是 700 mm 模数的挤压铝肋）。这是这栋楼最显著的识别特征，
 *      必须用真几何做，不能贴图 —— 侧看时的锯齿阴影全靠它。
 *   ③ 塔身**中部各开一个横向凹槽**（照片里那条深色长条）：高 12.6 m（3 层）、
 *      宽 30 m（两侧各留 6 m）、深 8 m，是「空中花园」露台，里面有绿植与
 *      木平台。凹槽只在前、后两个立面开，侧面不开。
 *   ④ 两塔顶部有 2.8 m 高差（照片里右塔低一截）。
 *   ⑤ 首层是 16.8 m 通高玻璃大堂（资料 18 m，扣掉结构取 16.8 = 4 层），
 *      把两塔底部连成一体 —— 这一段是**真内部**（能走进去看见设备），
 *      塔楼标准层则用「室内灯格贴图」做假内部，两者在 16.8 m 分界。
 *
 * 【三】设备放在哪儿
 *
 *   设备的流程、光幕锚点、标签、相机全都以**世界原点**为准，一动就全崩。
 *   所以不是「把设备搬进楼」，而是**让楼把设备包进去**：
 *   原点正好落在两塔之间的中庭正中（x=0，z=0），头顶是 22 m 宽的天井，
 *   四面是 16.8 m 高的透明幕墙 —— 从街上一眼能透过玻璃看到设备。
 *   这也是「墙全是玻璃，便于直接查看内部」这句要求的正解。
 *
 * 【四】不与设备冲突的硬约束（沿用第 143~145 轮的教训）
 *
 *   · 所有建筑构件 **castShadow = false**：主光 (9,13,7) 的阴影相机只覆盖
 *     设备周围十来米，楼一旦投影，阴影贴图分辨率会被 84 m 的楼撑爆，
 *     设备自身的阴影就糊了。
 *   · 大堂里的柱子、前台、绿植一律放在 |x| > 9 或 |z| > 9 之外，
 *     离设备包围盒（±3.4 × ±2.3）至少 5.6 m。
 *   · 场景雾从 (34, 96) 放远到 (90, 420)：设备在 15 m 内，雾量为 0，
 *     像素与加楼之前完全一致；90 m 外才开始吃雾，用来压远景。
 * =========================================================================== */

/* ---------------------------------------------------------------
 * 尺寸表（单位 m，1 世界单位 = 1 m）
 * ------------------------------------------------------------ */
const KX = {
  W: 42.0,          // 单塔平面宽（x）
  D: 43.0,          // 单塔进深（z）
  GAP: 22.0,        // 两塔净距 = 门洞宽
  POD: 16.8,        // 裙房高（4 层，对应资料 18 m 挑高大堂）
  FH: 4.2,          // 标准层高（资料 4.0，补结构层取 4.2）
  TOP_A: 84.0,      // 塔 A 屋面
  TOP_B: 81.2,      // 塔 B 屋面（照片里低一截）
  PAR: 1.30,        // 女儿墙高
  FIN: 0.70,        // 竖肋间距
  FIN_W: 0.18,      // 竖肋宽
  FIN_D: 0.44,      // 竖肋外挑
};
KX.X0 = -KX.W - KX.GAP / 2;      // -53  总宽左边界
KX.X1 = KX.W + KX.GAP / 2;       //  53
KX.AX0 = KX.X0;                  // -53  塔 A 左
KX.AX1 = -KX.GAP / 2;            // -11  塔 A 右
KX.BX0 = KX.GAP / 2;             //  11  塔 B 左
KX.BX1 = KX.X1;                  //  53
KX.Z0 = -KX.D / 2;               // -21.5
KX.Z1 = KX.D / 2;                //  21.5

/* 空中花园凹槽（前、后立面各一个） */
const GARDEN = { y0: 42.0, y1: 54.6, inset: 6.0, depth: 8.0 };

/* 序列化用的固定随机（同一次构建内一致，跨次不变） */
let seed = 20261130;
const rnd = () => {
  seed = (seed * 1664525 + 1013904223) % 4294967296;
  return seed / 4294967296;
};

/* ---------------------------------------------------------------
 * canvas 贴图小工具
 * ------------------------------------------------------------ */
const cv = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const tex = (canvas, srgb = true) => {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
};

/* ---------------------------------------------------------------
 * 合批器：同材质同 key 的几何 merge 成一个 mesh
 * ------------------------------------------------------------ */
function Bucket() {
  const map = new Map();
  const push = (key, mat, geo) => {
    if (!map.has(key)) map.set(key, { mat, list: [] });
    map.get(key).list.push(geo);
  };
  return {
    box(key, mat, w, h, d, x, y, z, ry) {
      const g = new THREE.BoxGeometry(w, h, d);
      if (ry) g.rotateY(ry);
      g.translate(x, y, z);
      push(key, mat, g);
    },
    plane(key, mat, w, h, x, y, z, rx, ry) {
      const g = new THREE.PlaneGeometry(w, h);
      if (rx) g.rotateX(rx);
      if (ry) g.rotateY(ry);
      g.translate(x, y, z);
      push(key, mat, g);
    },
    cyl(key, mat, r0, r1, h, seg, x, y, z, rx) {
      const g = new THREE.CylinderGeometry(r0, r1, h, seg, 1);
      if (rx) g.rotateX(rx);
      g.translate(x, y, z);
      push(key, mat, g);
    },
    sphere(key, mat, r, seg, x, y, z) {
      const g = new THREE.SphereGeometry(r, seg, Math.max(4, seg >> 1));
      g.translate(x, y, z);
      push(key, mat, g);
    },
    geo(key, mat, g) { push(key, mat, g); },
    flush(parent, out) {
      for (const [key, { mat, list }] of map) {
        const g = list.length === 1 ? list[0] : mergeGeometries(list, false);
        if (!g) continue;
        const m = new THREE.Mesh(g, mat);
        m.name = key;
        m.castShadow = false;          // 见文件头 §四
        m.receiveShadow = false;
        m.matrixAutoUpdate = false;
        m.updateMatrix();
        parent.add(m);
        if (out) out.push(m);
      }
      map.clear();
    },
  };
}

/* ---------------------------------------------------------------
 * 贴图
 * ------------------------------------------------------------ */

/** 塔楼标准层的「室内灯格」：**4 层 × 4 段**（整张 42 m × 16.8 m）。
 *
 *  为什么是 4 层不是 1 层：第一版每层一张图、垂直方向直接平铺 —— 结果每层
 *  亮暗完全一样，远看是规则的**百叶/斑马纹**，一点也不像写字楼。
 *  做成 4 层一张之后，垂直方向每 4 层才重复一次，随机感就出来了。
 *  平铺参数：repeat.x = 宽度 / 42，repeat.y = 高度 / 16.8。
 *
 *  为什么横向是「段」不是「开间」：真实幕墙的玻璃是**连续横带**，竖向只有
 *  0.7 m 一根的细肋（那是真几何做的事），贴图再画格就成了纱窗。
 */
function interiorTex() {
  const SEG = 4, FL = 4;
  const SW = 256, FH = 128;
  const W = SEG * SW, H = FL * FH;
  const c = cv(W, H), g = c.getContext('2d');
  g.fillStyle = '#05080d';
  g.fillRect(0, 0, W, H);

  for (let j = 0; j < FL; j++) {
    for (let i = 0; i < SEG; i++) {
      const x = i * SW, y = j * FH;
      const r = rnd();
      const lit = r < 0.40;
      const dim = !lit && r < 0.68;

      if (lit) {
        /* 亮着的一整段：天花最亮，落到地面是暖灰 */
        const gr = g.createLinearGradient(0, y + 8, 0, y + FH - 10);
        gr.addColorStop(0, '#eef3f5');
        gr.addColorStop(0.42, '#d8dfe3');
        gr.addColorStop(1, '#8b959c');
        g.fillStyle = gr;
        g.fillRect(x + 2, y + 8, SW - 4, FH - 18);

        /* 家具：一排工位（桌面 + 显示器） */
        g.fillStyle = 'rgba(26,28,28,0.46)';
        for (let k = 0; k < 4; k++) g.fillRect(x + 14 + k * 60, y + FH * 0.70, 42, 6);
        g.fillStyle = 'rgba(14,18,24,0.62)';
        for (let k = 0; k < 4; k++) {
          if (rnd() < 0.78) g.fillRect(x + 22 + k * 60, y + FH * 0.57, 17, 9);
        }
        /* 天花暗带 */
        g.fillStyle = 'rgba(10,12,16,0.34)';
        g.fillRect(x + 2, y + 8, SW - 4, 5);
      } else if (dim) {
        g.fillStyle = '#0d141c';
        g.fillRect(x + 2, y + 8, SW - 4, FH - 18);
        g.fillStyle = 'rgba(120,145,168,0.10)';
        g.fillRect(x + 2, y + 8, SW - 4, 4);
      } else {
        g.fillStyle = '#05080d';
        g.fillRect(x + 2, y + 8, SW - 4, FH - 18);
      }

      /* 段间：一条极淡的竖缝（同一片玻璃里的分隔，不能像窗框） */
      g.fillStyle = 'rgba(5,8,13,0.45)';
      g.fillRect(x, y, 2, FH);
    }
    /* 每层底部的楼板线 */
    g.fillStyle = '#04070a';
    g.fillRect(0, y0(j) + FH - 9, W, 9);
    g.fillStyle = 'rgba(4,7,10,0.55)';
    g.fillRect(0, y0(j), W, 3);
  }

  function y0(j) { return j * FH; }
  return tex(c);
}

/** 大堂地面：浅灰石材 + 深色拼缝 + 中心圆形拼花（设备站在上面） */
function lobbyTex() {
  const S = 1024;
  const c = cv(S, S), g = c.getContext('2d');
  g.fillStyle = '#2a333c';
  g.fillRect(0, 0, S, S);
  /* 石材斑驳 */
  for (let i = 0; i < 2600; i++) {
    const x = rnd() * S, y = rnd() * S, r = 2 + rnd() * 16;
    g.fillStyle = `rgba(${140 + rnd() * 40 | 0},${150 + rnd() * 40 | 0},${162 + rnd() * 40 | 0},${0.02 + rnd() * 0.05})`;
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  }
  /* 2.4 m 铺装缝（106 × 43 的大堂用 24 格 × 10 格） */
  g.strokeStyle = 'rgba(12,16,20,0.55)';
  g.lineWidth = 3;
  const cell = S / 24;
  for (let i = 0; i <= 24; i++) {
    g.beginPath(); g.moveTo(i * cell, 0); g.lineTo(i * cell, S); g.stroke();
  }
  for (let j = 0; j <= 24; j++) {
    g.beginPath(); g.moveTo(0, j * cell); g.lineTo(S, j * cell); g.stroke();
  }
  return tex(c);
}

/** 广场铺装：深灰荔枝面石材，1.8 m 一缝，带水渍 */
function plazaTex() {
  const S = 1024;
  const c = cv(S, S), g = c.getContext('2d');
  g.fillStyle = '#232a31';
  g.fillRect(0, 0, S, S);
  for (let i = 0; i < 2200; i++) {
    const x = rnd() * S, y = rnd() * S, r = 3 + rnd() * 22;
    g.fillStyle = `rgba(${120 + rnd() * 50 | 0},${128 + rnd() * 50 | 0},${138 + rnd() * 50 | 0},${0.02 + rnd() * 0.04})`;
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  }
  g.strokeStyle = 'rgba(10,14,18,0.5)';
  g.lineWidth = 2;
  const cell = S / 8;
  for (let i = 0; i <= 8; i++) {
    g.beginPath(); g.moveTo(i * cell, 0); g.lineTo(i * cell, S); g.stroke();
    g.beginPath(); g.moveTo(0, i * cell); g.lineTo(S, i * cell); g.stroke();
  }
  return tex(c);
}

/** 楼顶标识：恒温科技产教融合中心（中英双行，透明底，夜景发亮）
 *
 *  第 165 轮更名。这栋楼的体量、双塔 + 中庭门洞的造型是照重庆渝北
 *  「康田·凯旋国际」的实景建模的，原招牌沿用了真名；现在底座上跑的是
 *  芯片工作台产教融合实训线，牌子必须换成使用方名称。
 *
 *  改名字牵动排版：新名 10 个字，比原来「康田 · 凯旋国际」宽 43%，
 *  132 px 直排会顶到画布外（10×132 = 1320 > 1400 的安全区）。
 *  所以字号不再写死，改成**按可用宽度自适应**：先按理想字号量一遍总宽，
 *  超宽就等比缩下来，剩下的余量再均分成中文字距。以后换更长的名字也
 *  不会出血，不用再回来手调数字。
 */
function signTex() {
  const W = 1400, H = 300;
  const c = cv(W, H), g = c.getContext('2d');
  g.clearRect(0, 0, W, H);
  g.textAlign = 'center';
  g.textBaseline = 'middle';

  const CN = '恒温科技产教融合中心';
  const EN = 'HENGWEN TECH · INDUSTRY-EDUCATION INTEGRATION CENTER';
  const CN_FONT = '"Microsoft YaHei","Microsoft YaHei UI","PingFang SC",sans-serif';
  const EN_FONT = '"Helvetica Neue",Arial,sans-serif';
  const SAFE = W - 150;                       // 左右各留 75 px 安全边

  /* ---- 主名：浅冷白 + 淡青光晕（夜景发光字） ---- */

  /* 先占 86% 宽度排字，另外 14% 留给字距；
     字距是中文招牌的常规做法，比把字号拉满更透气、也不容易糊成一团 */
  const TARGET = SAFE * 0.86;
  let cnSize = 132;
  const cnWidth = (size) => {
    g.font = `700 ${size}px ${CN_FONT}`;
    let w = 0;
    for (const ch of CN) w += g.measureText(ch).width;
    return w;
  };
  let cnW = cnWidth(cnSize);
  if (cnW > TARGET) {
    cnSize = Math.floor(cnSize * TARGET / cnW);
    cnW = cnWidth(cnSize);
  }
  /* 余量均分到字间，上限 0.22 em（再宽字就散了） */
  const gap = Math.min((SAFE - cnW) / (CN.length - 1), cnSize * 0.22);
  const cnTotal = cnW + gap * (CN.length - 1);

  g.textAlign = 'left';
  g.shadowColor = 'rgba(150,225,255,0.75)';
  g.shadowBlur = 26;
  g.fillStyle = '#eaf7ff';
  let cx = W / 2 - cnTotal / 2;
  for (const ch of CN) {
    g.fillText(ch, cx, 118);
    cx += g.measureText(ch).width + gap;
  }
  g.shadowBlur = 0;
  g.textAlign = 'center';

  /* ---- 副名：英文，字距拉开（同样自适应，不写死 46 px） ---- */
  g.fillStyle = 'rgba(186,225,248,0.86)';
  let enSize = 46, sp = 6;
  const enWidth = (f, s) => {
    g.font = `500 ${f}px ${EN_FONT}`;
    return [...EN].reduce((a, ch) => a + g.measureText(ch).width + s, -s);
  };
  let enTotal = enWidth(enSize, sp);
  if (enTotal > SAFE * 0.96) {
    const k = SAFE * 0.96 / enTotal;
    enSize = Math.max(22, Math.floor(enSize * k));
    sp = Math.max(3, sp * k);
    enTotal = enWidth(enSize, sp);
  }
  g.font = `500 ${enSize}px ${EN_FONT}`;
  cx = W / 2 - enTotal / 2;
  for (const ch of EN) {
    g.fillText(ch, cx + g.measureText(ch).width / 2, 226);
    cx += g.measureText(ch).width + sp;
  }
  return tex(c);
}

/* ---------------------------------------------------------------
 * 楼体 LED 广告屏 · 流动字幕（第 166 轮）
 * ---------------------------------------------------------------
 * 样式照重庆本地的实际样本定（检索所得，非臆造）：
 *   · 江北嘴「十屏联动」——华夏银行 / 国开行 / 中国平安等十栋金融楼，
 *     12 万 m² 楼体、50 万颗 LED 点光源联动，红底白字大字滚动；
 *   · 解放碑 WFC（339 m）——黑底金字的楼体幕墙大屏，35280 m² 显示面积；
 *   · 观音桥苏宁「亚洲之光」——3788 m² 户外大屏，滚播标语。
 *   共性：单行、整面幕墙当像素屏、笔画粗（细宋体一滚就糊）、字间距拉开、
 *   字本身发光（户外屏亮度 5000~8000 cd/m²）。
 *
 * 这里取「黑底 + 冷白字」：凹槽内部本来就是暗的，屏"开着"但不跟建筑抢色。
 * 想换成康明斯那种「中国红底白字」，只改下面 LED.bg / LED.fg 两个值。
 *
 * 尺寸与节奏（公开规范）：字高 ≈ 视距 / 200；笔画间隙 1~2 px 防滚动粘连。
 * 此处 4 字、屏宽 22 m、屏高 5.4 m，字高 3.9 m（= 屏高 73%），
 * 一条 16 s 一循环：滚入 4 s → 停留 6 s → 滚出 4 s → 空档 2 s。
 * ------------------------------------------------------------ */
const LED = {
  w: 22.0,            // 屏宽 m（凹槽净宽 30 m，两侧各留 4 m 让绿植露出来）
  h: 5.40,            // 屏高 m
  y: 49.30,           // 屏中心标高（凹槽 42.0~54.6，绿植顶约 44.5，屏在其上）
  gap: 0.50,          // 屏面距凹槽外口的进深（藏在立面上，不像贴纸）
  /* 节奏：短标语不能匀速永远滚 —— 那样任意时刻都有一半概率看到「字被屏边
     切断」，像坏屏。真实走字屏对「一条能放下的短标语」是：
     从右侧滚入 → 居中停留 → 向左滚出 → 空档 → 再来一轮。 */
  inT: 4.0,           // 滚入秒数
  holdT: 6.0,         // 居中停留秒数（这段时间字完整，最好看）
  outT: 4.0,          // 滚出秒数
  gapT: 2.0,          // 空档秒数
  px: 1400,           // 屏面贴图分辨率（≈ 64 px/m）
  pxH: 344,
  bg: '#0a0c0f',      // 屏底（LED 模组黑）
  fg: '#f2fbff',      // 字（冷白，与楼顶发光字同色系）
  glow: 'rgba(140,225,255,0.85)',
};
LED.cycle = LED.inT + LED.holdT + LED.outT + LED.gapT;

/* 屏体登记表：只装在前立面（截图里那两块深色面板），渲染循环逐帧平移字幕 */
const LED_SCREENS = [];

/** 屏底：整块 LED 模组阵列。近看是点阵，远看是一片黑玻璃 */
function ledBgTex() {
  const W = 528, H = 130;                       // 22 : 5.4 ≈ 4.07 : 1
  const c = cv(W, H), g = c.getContext('2d');
  g.fillStyle = LED.bg;
  g.fillRect(0, 0, W, H);
  /* 模组接缝：4×4 一组，Alpha 极低 —— 只在贴近时能看见网格 */
  g.fillStyle = 'rgba(120,190,225,0.05)';
  for (let y = 0; y < H; y += 4) g.fillRect(0, y, W, 1);
  for (let x = 0; x < W; x += 4) g.fillRect(x, 0, 1, H);
  /* 四周压暗，模拟屏体边缘的漏光衰减 */
  const rg = g.createRadialGradient(W / 2, H / 2, H * 0.18, W / 2, H / 2, W * 0.62);
  rg.addColorStop(0, 'rgba(0,0,0,0)');
  rg.addColorStop(1, 'rgba(0,0,0,0.55)');
  g.fillStyle = rg;
  g.fillRect(0, 0, W, H);
  return tex(c);
}

/** 字幕条：按字宽裁一条（透明底），只画一遍字。
 *  运行时不重画字，只把这条 strip 平移 drawImage —— 这样字可以任意 x 摆，
 *  不必靠 texture.offset 循环，也就不会出现「定芯…一涂」那种切断。 */
function ledStrip(text) {
  const H = LED.pxH;
  const m = cv(8, H), mg = m.getContext('2d');
  const size = 250;
  const font = `900 ${size}px "Microsoft YaHei","Microsoft YaHei UI","PingFang SC",sans-serif`;
  mg.font = font;
  const pad = 46;                                // 留给外发光的余量
  const tw = Math.ceil(mg.measureText(text).width);
  const W = tw + pad * 2;

  const c = cv(W, H), g = c.getContext('2d');
  g.font = font;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const cx = W / 2, cy = H / 2 + 4;

  /* ① 外发光：屏是自发光，字周围必然有一圈晕（画两遍加强） */
  g.shadowColor = LED.glow;
  g.shadowBlur = 26;
  g.fillStyle = LED.fg;
  g.fillText(text, cx, cy);
  g.shadowBlur = 14;
  g.fillText(text, cx, cy);

  /* ② 实心：压掉发光的糊边，笔画边界要利落（滚动时不拖影） */
  g.shadowBlur = 0;
  g.fillText(text, cx, cy);

  /* ③ 点阵遮罩：横竖各切一刀，模拟 P6 模组的像素缝。
     只作用在字上（destination-out），Alpha 压得很低，远看是平滑的字 */
  g.globalCompositeOperation = 'destination-out';
  g.fillStyle = 'rgba(0,0,0,0.10)';
  for (let y = 0; y < H; y += 5) g.fillRect(0, y, W, 1);
  for (let x = 0; x < W; x += 5) g.fillRect(x, 0, 1, H);
  g.globalCompositeOperation = 'source-over';

  return { canvas: c, width: W, textW: tw };
}

/* 一条字幕的走位：滚入 → 居中停留 → 滚出 → 空档 */
function ledTick(s, dt) {
  s.t = (s.t + dt) % LED.cycle;
  const W = LED.px, tw = s.strip.width, cx = (W - tw) / 2;
  let x;
  if (s.t < LED.inT) {
    const k = s.t / LED.inT;
    x = W + (cx - W) * (1 - (1 - k) * (1 - k));        // 从右缘滑入，缓出
  } else if (s.t < LED.inT + LED.holdT) {
    x = cx;                                             // 居中停留
  } else if (s.t < LED.inT + LED.holdT + LED.outT) {
    const k = (s.t - LED.inT - LED.holdT) / LED.outT;
    x = cx + (-tw - cx) * (k * k);                      // 向左滑出，缓入
  } else {
    x = -tw - 8;                                        // 空档：完全移出屏外
  }
  x = Math.round(x);
  if (x === s.x) return;
  /* 限到 30 Hz：字幕贴图每帧上传一张 1400×344，没必要跟着 60 fps 走 */
  s.acc += dt;
  if (s.acc < 1 / 30) return;
  s.acc = 0;
  s.x = x;
  s.ctx.clearRect(0, 0, W, LED.pxH);
  s.ctx.drawImage(s.strip.canvas, x, 0);
  s.map.needsUpdate = true;
}

/** 光池贴图：径向渐变，加色混合用 */
function glowTex() {
  const S = 256;
  const c = cv(S, S), g = c.getContext('2d');
  const rg = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  rg.addColorStop(0, 'rgba(255,240,214,0.88)');
  rg.addColorStop(0.45, 'rgba(255,226,182,0.30)');
  rg.addColorStop(1, 'rgba(255,214,164,0)');
  g.fillStyle = rg;
  g.fillRect(0, 0, S, S);
  return tex(c);
}

/** 沥青路面：纯色底 + 细骨料噪点 */
function asphaltTex() {
  const S = 512;
  const c = cv(S, S), g = c.getContext('2d');
  g.fillStyle = '#14181d';
  g.fillRect(0, 0, S, S);
  for (let i = 0; i < 9000; i++) {
    const v = rnd();
    g.fillStyle = `rgba(${90 + v * 70 | 0},${94 + v * 70 | 0},${100 + v * 70 | 0},${0.05 + rnd() * 0.08})`;
    g.fillRect(rnd() * S, rnd() * S, 1 + rnd() * 2, 1 + rnd() * 2);
  }
  return tex(c);
}

/* ---------------------------------------------------------------
 * 材质
 * ------------------------------------------------------------ */
function makeMaterials() {
  return {
    /* 玻璃：LOW-E，低反射（资料原话「反射率低」），能看清内部 */
    glass: new THREE.MeshStandardMaterial({
      color: 0x6f96ad, metalness: 0.92, roughness: 0.055,
      transparent: true, opacity: 0.155, envMapIntensity: 1.10,
      side: THREE.DoubleSide, depthWrite: false,
    }),
    /* 大堂天花灯膜：**只发光、不照明** —— 不能用 PointLight，否则会改设备的受光
       （第 145 轮的硬约束：加壳不能动设备的受光关系） */
    warm: new THREE.MeshBasicMaterial({ color: 0xffe3ba, toneMapped: false }),
    /* 地面光池：加色圆片，把「灯照亮地面」这件事画出来 */
    glow: new THREE.MeshBasicMaterial({
      map: glowTex(), transparent: true, opacity: 0.95, depthWrite: false,
      blending: THREE.AdditiveBlending, toneMapped: false, color: 0xffe0b0,
    }),
    /* 竖向鳍片：铝，磨砂。夜里被楼内灯光侧照，是中性银灰 ——
       太亮会糊成一片白，太暗就和玻璃分不开，取 0x8b98a2。 */
    fin: new THREE.MeshStandardMaterial({ color: 0x8b98a2, metalness: 0.80, roughness: 0.40 }),
    /* 层间线与竖梃：深铝 */
    mull: new THREE.MeshStandardMaterial({ color: 0x4d565e, metalness: 0.75, roughness: 0.45 }),
    /* 自动门玻璃（第 153 轮）：12 mm 钢化，比幕墙「更透」——幕墙 0.155 是刻意的
       （要压住室内灯格贴图），门扇后面什么都没有，再压就成了一块灰板。
       opacity 0.06 + depthWrite:false：既是玻璃，也不挡后面设备的像素。 */
    doorGlass: new THREE.MeshStandardMaterial({
      color: 0xc9dee8, metalness: 0.25, roughness: 0.02,
      transparent: true, opacity: 0.10, envMapIntensity: 1.35,
      side: THREE.DoubleSide, depthWrite: false,
    }),
    /* 门框亮铝（银行自动门标配：阳极氧化银，比 mull 亮一档） */
    alu: new THREE.MeshStandardMaterial({ color: 0xb6c0c8, metalness: 0.88, roughness: 0.24 }),
    /* 楼板边 / 结构 */
    slab: new THREE.MeshStandardMaterial({ color: 0x3b434a, metalness: 0.30, roughness: 0.72 }),
    /* 混凝土 / 石材 */
    conc: new THREE.MeshStandardMaterial({ color: 0x7d858c, metalness: 0.05, roughness: 0.88 }),
    /* 深色金属（雨棚、栏杆、屋顶设备） */
    dark: new THREE.MeshStandardMaterial({ color: 0x2b3238, metalness: 0.65, roughness: 0.52 }),
    /* 木饰面（空中花园）。第一版用 0x6b4f38，被主光一照变成一块橘色广告牌 ——
       真实的空中花园在夜里是近黑的深棕，只有灯带亮着。 */
    wood: new THREE.MeshStandardMaterial({ color: 0x241b15, metalness: 0.02, roughness: 0.86 }),
    /* 绿植 */
    leaf: new THREE.MeshStandardMaterial({ color: 0x1d3527, metalness: 0.0, roughness: 0.94 }),
    leaf2: new THREE.MeshStandardMaterial({ color: 0x27432f, metalness: 0.0, roughness: 0.94 }),
    trunk: new THREE.MeshStandardMaterial({ color: 0x3a2f26, metalness: 0.0, roughness: 0.95 }),
    /* 自发光：青色灯带 */
    cyan: new THREE.MeshBasicMaterial({ color: 0x7fe3ff, toneMapped: false }),
    /* 自发光：红色航空障碍灯 */
    red: new THREE.MeshBasicMaterial({ color: 0xff4a3a, toneMapped: false }),
    /* 大堂地面：106 × 43 m，贴图 24 格 → repeat 2.46（每格约 1.8 m） */
    lobby: (() => {
      const t = lobbyTex();
      t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(2.46, 1);
      return new THREE.MeshStandardMaterial({ map: t, metalness: 0.12, roughness: 0.40, emissive: 0x0e141a, emissiveIntensity: 1.0 });
    })(),
    /* 广场：350 m 上铺 20 次 → 每格 2.2 m */
    plaza: (() => {
      const t = plazaTex();
      t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(60, 60);
      return new THREE.MeshStandardMaterial({ map: t, metalness: 0.04, roughness: 0.86 });
    })(),
    /* 沥青 */
    road: (() => {
      const t = asphaltTex();
      t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(40, 2);
      return new THREE.MeshStandardMaterial({ map: t, metalness: 0.02, roughness: 0.95 });
    })(),
    /* 路缘石 / 人行道 */
    kerb: new THREE.MeshStandardMaterial({ color: 0x676e75, metalness: 0.02, roughness: 0.88 }),
  };
}

/* ---------------------------------------------------------------
 * 立面生成
 *
 *   facade(B, F, a0, a1, y0, y1, opt)
 *     F = { ax:'z'|'x', s:+1|-1, p:坐标 }   s 是法线朝向
 *     ax='z' 时 a 是 x；ax='x' 时 a 是 z
 *
 *   每一块墙 = ① 玻璃面 ② 内侧灯格面 ③ 竖向密肋 ④ 层间横线
 * ------------------------------------------------------------ */
function facade(B, M, F, a0, a1, y0, y1, opt = {}) {
  const w = a1 - a0, h = y1 - y0;
  if (w <= 0.01 || h <= 0.01) return;
  const ac = (a0 + a1) / 2;
  const yc = (y0 + y1) / 2;
  const rot = F.ax === 'z' ? (F.s > 0 ? 0 : Math.PI) : (F.s > 0 ? Math.PI / 2 : -Math.PI / 2);
  const put = (dx, dy, dz) => (F.ax === 'z'
    ? [ac + dx, yc + dy, F.p + F.s * dz]
    : [F.p + F.s * dz, yc + dy, ac + dx]);

  /* ① 玻璃 */
  if (opt.glass !== false) {
    const [gx, gy, gz] = put(0, 0, 0.02);
    B.plane('KX_玻璃', M.glass, w, h, gx, gy, gz, 0, rot);
  }

  /* ② 内侧灯格（贴图面，距玻璃 0.42 m —— 这段空隙就是「幕墙腔」，
        从侧面斜看时会出现真实的两层错位，比单层玻璃厚片更像幕墙） */
  if (opt.inner !== false) {
    const t = opt.innerTex.clone();
    t.needsUpdate = true;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(Math.max(0.4, w / 42), Math.max(0.5, h / (KX.FH * 4)));
    t.offset.set(rnd(), 0);
    const mat = new THREE.MeshBasicMaterial({ map: t, toneMapped: false });
    const [ix, iy, iz] = put(0, 0, -0.42);
    B.plane('KX_室内_' + (opt.tag || 'x'), mat, w, h, ix, iy, iz, 0, rot);
  }

  /* ③ 竖向鳍片：从块的左端起，0.70 m 一根 */
  if (opt.fins !== false) {
    const step0 = opt.finStep || KX.FIN;
    const n = Math.max(1, Math.round(w / step0));
    const step = w / n;
    for (let i = 0; i <= n; i++) {
      const dx = -w / 2 + i * step;
      const [fx, fy, fz] = put(dx, 0, KX.FIN_D / 2 + 0.02);
      if (F.ax === 'z') B.box('KX_鳍片', M.fin, KX.FIN_W, h, KX.FIN_D, fx, fy, fz);
      else B.box('KX_鳍片', M.fin, KX.FIN_D, h, KX.FIN_W, fx, fy, fz);
    }
  }

  /* ④ 层间横线：每 4.2 m 一道（从裙房顶开始对齐） */
  if (opt.lines !== false) {
    const yStart = Math.ceil((y0 - KX.POD) / KX.FH) * KX.FH + KX.POD;
    for (let y = yStart; y < y1 - 0.2; y += KX.FH) {
      const [lx, ly, lz] = put(0, y - yc, 0.36);
      if (F.ax === 'z') B.box('KX_层间线', M.mull, w, 0.16, 0.34, lx, ly, lz);
      else B.box('KX_层间线', M.mull, 0.34, 0.16, w, lx, ly, lz);
    }
  }
}

/* ---------------------------------------------------------------
 * 空中花园凹槽（前 / 后立面各一个）
 *   在塔的立面上挖掉 x ∈ [xa+inset, xb-inset]，y ∈ [y0, y1]，
 *   深 depth；补上：后墙（木饰面 + 灯带）、顶板、底板、两侧墙、
 *   玻璃栏杆、绿植、吊顶灯。
 * ------------------------------------------------------------ */
function skyGarden(group, meshes, M, xa, xb, zSide, ledText) {
  const B = Bucket();
  const s = zSide;                       // +1 前立面，-1 后立面
  const x0 = xa + GARDEN.inset, x1 = xb - GARDEN.inset;
  const y0 = GARDEN.y0, y1 = GARDEN.y1;
  const zf = s * KX.Z1;                  // 外立面
  const zb = zf - s * GARDEN.depth;      // 后墙（往里 depth）
  const w = x1 - x0, h = y1 - y0;
  const xc = (x0 + x1) / 2, yc = (y0 + y1) / 2;

  /* 后墙：实墙 + 深色背板 + 横向木格栅 + 两道细灯带。
     —— 第 147 轮第一版是整面木饰（0x6b4f38），被主光一照就是一块橘色大板，
        从街上看像贴了张广告。改成格栅后，夜里只剩「暗背景 + 一排细线」，
        这才是空中花园该有的样子。 */
  B.box('KX_凹槽墙', M.slab, w, h, 0.35, xc, yc, zb - s * 0.17);
  B.box('KX_凹槽背板', M.dark, w - 0.4, h - 0.4, 0.08, xc, yc, zb + s * 0.10);
  for (let k = 0; k < 7; k++) {
    B.box('KX_木饰', M.wood, w - 0.7, 0.28, 0.16, xc, y0 + 0.95 + k * 1.72, zb + s * 0.24);
  }
  for (let k = 0; k < 2; k++) {
    B.box('KX_灯带', M.cyan, w - 1.6, 0.12, 0.05, xc, y0 + 2.4 + k * 8.0, zb + s * 0.30);
  }

  /* 顶板 / 底板 */
  B.box('KX_凹槽板', M.slab, w + 0.6, 0.45, GARDEN.depth, xc, y1 + 0.22, (zf + zb) / 2);
  B.box('KX_凹槽板', M.slab, w + 0.6, 0.45, GARDEN.depth, xc, y0 - 0.22, (zf + zb) / 2);
  /* 底板面层：木平台 */
  B.box('KX_木饰', M.wood, w - 0.5, 0.08, GARDEN.depth - 0.5, xc, y0 + 0.05, (zf + zb) / 2);

  /* 两侧墙 */
  B.box('KX_凹槽墙', M.slab, 0.35, h, GARDEN.depth, x0 - 0.17, yc, (zf + zb) / 2);
  B.box('KX_凹槽墙', M.slab, 0.35, h, GARDEN.depth, x1 + 0.17, yc, (zf + zb) / 2);

  /* 玻璃栏杆（离外立面 0.6 m，通高 1.15 m） */
  const zr = zf - s * 0.6;
  B.plane('KX_栏杆玻璃', M.glass, w - 0.6, 1.15, xc, y0 + 0.62, zr, 0, 0);
  B.box('KX_栏杆扶手', M.dark, w - 0.5, 0.07, 0.10, xc, y0 + 1.22, zr);

  /* 绿植：一排球状树冠 + 盆栽 */
  for (let i = 0; i < 7; i++) {
    const px = x0 + 1.6 + i * ((w - 3.2) / 6);
    const pz = zb + s * (1.4 + rnd() * 3.2);
    const r = 0.55 + rnd() * 0.35;
    B.cyl('KX_树池', M.conc, r * 0.55, r * 0.62, 0.55, 10, px, y0 + 0.28, pz);
    B.cyl('KX_树干', M.trunk, 0.07, 0.09, 1.1, 6, px, y0 + 1.0, pz);
    B.sphere('KX_叶2a', M.leaf2, r, 8, px, y0 + 1.7 + r * 0.3, pz);
    B.sphere('KX_叶2b', M.leaf2, r * 0.72, 7, px + 0.35, y0 + 1.35, pz - s * 0.3);
  }

  /* 吊顶：两道线性灯（贴顶板下沿） */
  for (const dz of [1.6, 4.0]) {
    B.box('KX_灯带', M.cyan, w - 2.0, 0.05, 0.05, xc, y1 - 0.55, zf - s * dz);
  }

  /* ---------------- LED 广告屏（第 166 轮） ----------------
     就是截图里那两块深色面板：凹槽内、绿植之上、横向占满。
     屏面往回退 0.5 m，藏在立面里侧 —— 从街上斜着看上不去，从正面看是整块屏。 */
  if (ledText) {
    const zs = zf - s * LED.gap;

    /* 屏体边框：0.14 m 铝型材，四边各一根，把屏和黑墙分开 */
    B.box('KX_屏框', M.mull, LED.w + 0.28, 0.14, 0.20, xc, LED.y + LED.h / 2 + 0.07, zs);
    B.box('KX_屏框', M.mull, LED.w + 0.28, 0.14, 0.20, xc, LED.y - LED.h / 2 - 0.07, zs);
    B.box('KX_屏框', M.mull, 0.14, LED.h + 0.28, 0.20, xc - LED.w / 2 - 0.07, LED.y, zs);
    B.box('KX_屏框', M.mull, 0.14, LED.h + 0.28, 0.20, xc + LED.w / 2 + 0.07, LED.y, zs);

    /* 屏底（LED 模组阵列） */
    const bg = new THREE.Mesh(
      new THREE.PlaneGeometry(LED.w, LED.h),
      new THREE.MeshBasicMaterial({ map: ledBgTex(), toneMapped: false })
    );
    bg.position.set(xc, LED.y, zs);
    if (s < 0) bg.rotation.y = Math.PI;
    bg.name = 'KX_LED屏底';
    group.add(bg); meshes.push(bg);

    /* 字幕层：一张 1400×344 的透明画布，运行时只按 x 平移画字幕条。
       —— 只在这张画布上 drawImage，不重画字，所以开销可控。 */
    const strip = ledStrip(ledText);
    const canvas = cv(LED.px, LED.pxH);
    const cctx = canvas.getContext('2d');
    const sx0 = Math.round((LED.px - strip.width) / 2);
    cctx.drawImage(strip.canvas, sx0, 0);
    const map = tex(canvas);

    const tx = new THREE.Mesh(
      new THREE.PlaneGeometry(LED.w, LED.h),
      new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, toneMapped: false })
    );
    tx.position.set(xc, LED.y, zs + s * 0.03);
    if (s < 0) tx.rotation.y = Math.PI;
    tx.name = 'KX_LED字幕';
    tx.renderOrder = 3;
    group.add(tx); meshes.push(tx);

    /* 起始停在「正好居中」那一刻：开门第一眼就是完整四个字 */
    LED_SCREENS.push({ ctx: cctx, map, strip, x: sx0, t: LED.inT, acc: 0, text: ledText });
  }

  B.flush(group, meshes);
}

/* ===========================================================================
 * 主构建
 * =========================================================================== */
export function buildKaixuan(viewer) {
  const M = makeMaterials();
  const innerTex = interiorTex();
  LED_SCREENS.length = 0;          // 重建时清空登记表（热更新会重复调用）

  const group = new THREE.Group();
  group.name = 'KX_恒温科技产教融合中心';
  viewer.scene.add(group);

  const gTowerA = new THREE.Group(); gTowerA.name = 'KX_塔A';
  const gTowerB = new THREE.Group(); gTowerB.name = 'KX_塔B';
  const gPodium = new THREE.Group(); gPodium.name = 'KX_裙房大堂';
  const gSite = new THREE.Group(); gSite.name = 'KX_场地';
  const gCtx = new THREE.Group(); gCtx.name = 'KX_周边';
  group.add(gTowerA, gTowerB, gPodium, gSite, gCtx);

  const meshes = [];
  let autoDoor = null;          // 裙房入口自动门控制器（③-b 里构建）

  /* 立面法向常量 */
  const FZ1 = { ax: 'z', s: 1, p: KX.Z1 };    // 前（+z）
  const FZ0 = { ax: 'z', s: -1, p: KX.Z0 };   // 后（-z）
  const FX0 = { ax: 'x', s: -1, p: KX.X0 };   // 左（-x）
  const FX1 = { ax: 'x', s: 1, p: KX.X1 };    // 右（+x）
  const FAin = { ax: 'x', s: 1, p: KX.AX1 };  // 塔 A 朝中庭（+x）
  const FBin = { ax: 'x', s: -1, p: KX.BX0 }; // 塔 B 朝中庭（-x）

  /* ============ ① 塔 A ============ */
  {
    const B = Bucket();
    const xa = KX.AX0, xb = KX.AX1, top = KX.TOP_A;
    const g0 = GARDEN.y0, g1 = GARDEN.y1;

    /* 前立面：被凹槽切成四块（下段 / 左耳 / 右耳 / 上段） */
    facade(B, M, FZ1, xa, xb, KX.POD, g0, { innerTex, tag: 'A前下' });
    facade(B, M, FZ1, xa, xa + GARDEN.inset, g0, g1, { innerTex, tag: 'A前左' });
    facade(B, M, FZ1, xb - GARDEN.inset, xb, g0, g1, { innerTex, tag: 'A前右' });
    facade(B, M, FZ1, xa, xb, g1, top, { innerTex, tag: 'A前上' });

    /* 后立面：同 */
    facade(B, M, FZ0, xa, xb, KX.POD, g0, { innerTex, tag: 'A后下' });
    facade(B, M, FZ0, xa, xa + GARDEN.inset, g0, g1, { innerTex, tag: 'A后左' });
    facade(B, M, FZ0, xb - GARDEN.inset, xb, g0, g1, { innerTex, tag: 'A后右' });
    facade(B, M, FZ0, xa, xb, g1, top, { innerTex, tag: 'A后上' });

    /* 左右立面：整片 */
    facade(B, M, FX0, KX.Z0, KX.Z1, KX.POD, top, { innerTex, tag: 'A左' });
    facade(B, M, FAin, KX.Z0, KX.Z1, KX.POD, top, { innerTex, tag: 'A内' });

    /* 屋面 + 女儿墙（女儿墙外倾 0.12，做出厚度） */
    B.box('KX_屋面', M.conc, KX.W, 0.40, KX.D, (xa + xb) / 2, top - 0.20, 0);
    for (const [w, d, x, z] of [[KX.W + 0.3, 0.45, (xa + xb) / 2, KX.Z1], [KX.W + 0.3, 0.45, (xa + xb) / 2, KX.Z0]]) {
      B.box('KX_女儿墙', M.conc, w, KX.PAR, d, x, top + KX.PAR / 2, z);
    }
    for (const x of [xa, xb]) {
      B.box('KX_女儿墙', M.conc, 0.45, KX.PAR, KX.D + 0.3, x, top + KX.PAR / 2, 0);
    }
    /* 女儿墙压顶灯带 */
    B.box('KX_灯带', M.cyan, KX.W - 1.0, 0.05, 0.06, (xa + xb) / 2, top + KX.PAR + 0.02, KX.Z1 + 0.24);

    /* 屋顶花园：种植池 + 灌木 + 汀步 */
    for (let i = 0; i < 5; i++) {
      const px = xa + 5 + i * 7.6, pz = KX.Z0 + 6 + (i % 2) * 5;
      B.box('KX_树池', M.conc, 4.0, 0.55, 3.0, px, top + 0.28, pz);
      for (let k = 0; k < 3; k++) {
        B.sphere('KX_叶2a', M.leaf2, 0.9 + rnd() * 0.4, 7,
          px - 1.2 + k * 1.2, top + 1.0, pz + (rnd() - 0.5) * 1.2);
      }
    }
    /* 屋顶机房 + 冷却塔 */
    B.box('KX_屋面设备', M.dark, 8.0, 2.6, 6.0, (xa + xb) / 2 - 6, top + 1.3, KX.Z0 + 5.5);
    for (let i = 0; i < 3; i++) {
      B.cyl('KX_屋面设备', M.dark, 1.5, 1.5, 1.2, 12, (xa + xb) / 2 + 5 + i * 4, top + 0.6, KX.Z0 + 7);
    }
    /* 航空障碍灯 ×4（红）：屋顶四角，规范要求高层建筑顶部设障碍照明 */
    for (const [px, pz] of [[xa + 0.7, KX.Z1 - 0.7], [xb - 0.7, KX.Z1 - 0.7],
                            [xa + 0.7, KX.Z0 + 0.7], [xb - 0.7, KX.Z0 + 0.7]]) {
      B.cyl('KX_障碍灯杆', M.dark, 0.07, 0.07, 0.55, 6, px, top + KX.PAR + 0.28, pz);
      B.sphere('KX_障碍灯', M.red, 0.22, 8, px, top + KX.PAR + 0.62, pz);
    }

    /* 楼顶标识：30 × 6.4 m 发光字牌，贴在前立面 77.4~83.8 m 处。
       深色底板先垫一层，字牌再压在底板前面 0.17 m —— 夜里字牌自身发亮，
       底板把背后的鳍片挡住，字才读得清。 */
    B.box('KX_标识底板', M.dark, 31.2, 7.2, 0.34, (xa + xb) / 2, top - 3.5, KX.Z1 + 0.50);
    B.box('KX_灯带', M.cyan, 30.4, 0.05, 0.05, (xa + xb) / 2, top - 7.05, KX.Z1 + 0.70);
    const signMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(30.0, 6.42),
      new THREE.MeshBasicMaterial({ map: signTex(), transparent: true, toneMapped: false, depthWrite: false })
    );
    signMesh.position.set((xa + xb) / 2, top - 3.5, KX.Z1 + 0.69);
    signMesh.name = 'KX_顶部标识';
    signMesh.renderOrder = 2;
    gTowerA.add(signMesh);
    meshes.push(signMesh);

    B.flush(gTowerA, meshes);
    /* 前立面那块屏：塔 A 挂「一涂定芯」（后立面不装，截图里只有朝广场这一面） */
    skyGarden(gTowerA, meshes, M, xa, xb, 1, '一涂定芯');
    skyGarden(gTowerA, meshes, M, xa, xb, -1);
  }

  /* ============ ② 塔 B（与塔 A 镜像，屋面低 2.8 m） ============ */
  {
    const B = Bucket();
    const xa = KX.BX0, xb = KX.BX1, top = KX.TOP_B;
    const g0 = GARDEN.y0, g1 = GARDEN.y1;

    facade(B, M, FZ1, xa, xb, KX.POD, g0, { innerTex, tag: 'B前下' });
    facade(B, M, FZ1, xa, xa + GARDEN.inset, g0, g1, { innerTex, tag: 'B前左' });
    facade(B, M, FZ1, xb - GARDEN.inset, xb, g0, g1, { innerTex, tag: 'B前右' });
    facade(B, M, FZ1, xa, xb, g1, top, { innerTex, tag: 'B前上' });

    facade(B, M, FZ0, xa, xb, KX.POD, g0, { innerTex, tag: 'B后下' });
    facade(B, M, FZ0, xa, xa + GARDEN.inset, g0, g1, { innerTex, tag: 'B后左' });
    facade(B, M, FZ0, xb - GARDEN.inset, xb, g0, g1, { innerTex, tag: 'B后右' });
    facade(B, M, FZ0, xa, xb, g1, top, { innerTex, tag: 'B后上' });

    facade(B, M, FX1, KX.Z0, KX.Z1, KX.POD, top, { innerTex, tag: 'B右' });
    facade(B, M, FBin, KX.Z0, KX.Z1, KX.POD, top, { innerTex, tag: 'B内' });

    B.box('KX_屋面', M.conc, KX.W, 0.40, KX.D, (xa + xb) / 2, top - 0.20, 0);
    for (const [w, d, x, z] of [[KX.W + 0.3, 0.45, (xa + xb) / 2, KX.Z1], [KX.W + 0.3, 0.45, (xa + xb) / 2, KX.Z0]]) {
      B.box('KX_女儿墙', M.conc, w, KX.PAR, d, x, top + KX.PAR / 2, z);
    }
    for (const x of [xa, xb]) {
      B.box('KX_女儿墙', M.conc, 0.45, KX.PAR, KX.D + 0.3, x, top + KX.PAR / 2, 0);
    }
    B.box('KX_灯带', M.cyan, KX.W - 1.0, 0.05, 0.06, (xa + xb) / 2, top + KX.PAR + 0.02, KX.Z1 + 0.24);

    for (let i = 0; i < 4; i++) {
      const px = xa + 6 + i * 9.2, pz = KX.Z0 + 7 + (i % 2) * 6;
      B.box('KX_树池', M.conc, 4.0, 0.55, 3.0, px, top + 0.28, pz);
      for (let k = 0; k < 3; k++) {
        B.sphere('KX_叶2a', M.leaf2, 0.9 + rnd() * 0.4, 7,
          px - 1.2 + k * 1.2, top + 1.0, pz + (rnd() - 0.5) * 1.2);
      }
    }
    B.box('KX_屋面设备', M.dark, 7.0, 2.4, 5.0, (xa + xb) / 2 + 5, top + 1.2, KX.Z0 + 6);
    for (const [px, pz] of [[xa + 0.7, KX.Z1 - 0.7], [xb - 0.7, KX.Z1 - 0.7],
                            [xa + 0.7, KX.Z0 + 0.7], [xb - 0.7, KX.Z0 + 0.7]]) {
      B.cyl('KX_障碍灯杆', M.dark, 0.07, 0.07, 0.55, 6, px, top + KX.PAR + 0.28, pz);
      B.sphere('KX_障碍灯', M.red, 0.22, 8, px, top + KX.PAR + 0.62, pz);
    }

    B.flush(gTowerB, meshes);
    skyGarden(gTowerB, meshes, M, xa, xb, 1, '智造恒温');
    skyGarden(gTowerB, meshes, M, xa, xb, -1);
  }

  /* ============ ③ 裙房：16.8 m 通高玻璃大堂（真内部） ============ */
  {
    const B = Bucket();

    /* 外壳玻璃：四面，只有玻璃 + 竖梃，不要灯格（里面是真的） */
    /* 前立面拆三段：塔 A 段 / **中庭展示窗** / 塔 B 段。
       中庭这 22 m 不设竖肋 —— 从街上直接看到大堂中央的设备。
       别的立面是幕墙，这一跨是橱窗。 */
    facade(B, M, FZ1, KX.X0, KX.AX1, 0, KX.POD, { inner: false, finStep: 2.1, tag: '裙前A' });

    /* 【第 153 轮】中庭这一跨要让**门洞真空出来**。原来是 0…16.8 m 一整片玻璃，
       站在广场上看过去就是一层灰玻璃 + 密密竖肋，设备透不过去（用户反馈
       「大门挡视野」）。现在拆成四块，中间 7.2 m 交给自动门（见 ③-b）：
         · 5.4…16.8 m  门上玻璃（门头梁以上，仍是通透的橱窗）
         · 0…5.4 m 两侧 固定侧窗（门扇开启后滑到它背后，就是银行门的做法）
         · 3.58…5.4 m  门洞上方的横档玻璃 */
    const FIX_L = -3.6, FIX_R = 3.6;                    // 门洞净宽 7.2 m
    facade(B, M, FZ1, KX.AX1, KX.BX0, 5.4, KX.POD, { inner: false, fins: false, lines: false, tag: '裙前中上' });
    facade(B, M, FZ1, KX.AX1, FIX_L, 0, 5.4, { inner: false, fins: false, lines: false, tag: '裙前中左' });
    facade(B, M, FZ1, FIX_R, KX.BX0, 0, 5.4, { inner: false, fins: false, lines: false, tag: '裙前中右' });
    facade(B, M, FZ1, FIX_L, FIX_R, 3.58, 5.4, { inner: false, fins: false, lines: false, tag: '裙前中横' });

    facade(B, M, FZ1, KX.BX0, KX.X1, 0, KX.POD, { inner: false, finStep: 2.1, tag: '裙前B' });
    facade(B, M, FZ0, KX.X0, KX.X1, 0, KX.POD, { inner: false, finStep: 2.1, tag: '裙后' });
    facade(B, M, FX0, KX.Z0, KX.Z1, 0, KX.POD, { inner: false, finStep: 2.1, tag: '裙左' });
    facade(B, M, FX1, KX.Z0, KX.Z1, 0, KX.POD, { inner: false, finStep: 2.1, tag: '裙右' });

    /* ---------- ③-b 银行式「红外感应自动平移门」（第 153 轮） ----------
     * 用户反馈：「这个大门有点挡视野，不能直观地看到设备」。
     * 射线实测确认挡视线的就是这一块：`KX_玻璃`（裙房正立面 0…16.8 m 整片幕墙）、
     * `KX_门框`（19 m 深色横梁）、`KX_雨棚`（30 × 4.2 m、0.28 m 厚铝板，广场平视
     * 正好横在视线上）——三件都拆了，详见 ③-b 末尾的雨棚说明。
     *
     * 改成银行 / 甲级写字楼大堂最常见的**自动平移感应门**，参数按市面双扇机组取
     * （通仕 / 捷诺德一类，检索到的规格区间见括号）：
     *   · 门扇 1.8 × 3.2 m，12 mm 钢化玻璃 + 铝合金包边
     *     （单扇宽 600~1800 mm、高 2100~3500 mm ✓）
     *   · 4 樘对开，净开 7.2 m；导轨 14.4 m —— 开启后门扇叠到两侧固定窗背后，
     *     和商场大堂门一样，不会「凭空缩进去」
     *   · 开门速度 0.9 m/s（实物 0.15~0.5 m/s，孪生体里取快一倍，否则镜头一近
     *     要干等 8 秒；行程 3.6 m ÷ 0.9 ≈ 4 s，看起来正好是「感应门」的节奏）
     *   · 微波雷达 + 红外光幕双感应（实物探测 0.5~1.5 m）—— 这里放大到 18 m，
     *     镜头靠近就开；不然得把相机贴到玻璃上才触发，交互上没有意义
     *   · 门头导轨箱（内藏无刷电机）、地面导向槽、不锈钢门槛、两只感应器、
     *     青色状态灯带、通高红外光幕
     * 门扇必须是**独立 mesh**（不能进 Bucket 合并），否则滑不动。
     */
    const LEAF_W = 1.8, LEAF_H = 3.2;
    const DOOR_Z = KX.Z1 - 0.14;        // 门扇比幕墙内退 14 cm，滑到侧窗背后不打架
    const TRAVEL = 3.6;                 // 每樘行程 = 两樘门宽

    const lensMat = new THREE.MeshBasicMaterial({ color: 0xff5a5a, toneMapped: false });
    const lampMat = new THREE.MeshBasicMaterial({ color: 0xff5a5a, toneMapped: false });

    const leaves = [];
    const mkLeaf = (cx, dir, hs) => {
      const g = new THREE.Group();
      g.name = 'KX_门扇';
      g.position.set(cx, 0, DOOR_Z);

      const F = 0.055, SH = 0.16, HH = 0.12;      // 竖梃 / 下冒头 / 上冒头
      const gw = LEAF_W - F * 2, gh = LEAF_H - SH - HH;

      const gl = new THREE.Mesh(new THREE.PlaneGeometry(gw, gh), M.doorGlass);
      gl.position.set(0, SH + gh / 2, 0);
      gl.name = 'KX_门扇玻璃';
      g.add(gl);

      const bar = (w, h, d, x, y) => {
        const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), M.alu);
        m.position.set(x, y, 0);
        m.name = 'KX_门扇框';
        g.add(m);
      };
      bar(F, LEAF_H, 0.075, -(LEAF_W / 2 - F / 2), LEAF_H / 2);
      bar(F, LEAF_H, 0.075, +(LEAF_W / 2 - F / 2), LEAF_H / 2);
      bar(LEAF_W, HH, 0.075, 0, LEAF_H - HH / 2);
      bar(LEAF_W, SH, 0.075, 0, SH / 2);

      /* 竖长拉手（1.25 m 不锈钢），装在中缝那一侧 —— 门一开就往两边分 */
      const hx = hs * (LEAF_W / 2 - 0.16);
      const hb = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 1.25, 12), M.alu);
      hb.position.set(hx, 1.62, 0.085);
      hb.name = 'KX_门扇拉手';
      g.add(hb);
      for (const dy of [-0.56, 0.56]) {
        const st = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.017, 0.09, 8), M.alu);
        st.rotation.x = Math.PI / 2;
        st.position.set(hx, 1.62 + dy, 0.045);
        g.add(st);
      }

      gPodium.add(g);
      return { g, x0: cx, dir };
    };

    /* 关闭时 4 樘连续盖住 −3.6…3.6；开启后叠到 ±(3.6…7.2)，正好在侧窗背后 */
    leaves.push(mkLeaf(-2.7, -1, +1));
    leaves.push(mkLeaf(-0.9, -1, +1));
    leaves.push(mkLeaf(+0.9, +1, -1));
    leaves.push(mkLeaf(+2.7, +1, -1));

    /* 门头导轨箱：**藏到横档玻璃后面**（z 内退 44 cm），从广场看是一层玻璃，
       看不到方盒子。上一版是 0.38 m 高的深色箱体贴在玻璃前，被用户当成
       「屋檐」——连同底下那条 14 m 状态灯带，正好横在设备前面。
       现在做成 0.16 m 的铝型材（无框自动门的标准吊轨高度），颜色取门框同色。 */
    B.box('KX_门头导轨', M.alu, 14.8, 0.16, 0.22, 0, LEAF_H + 0.08, KX.Z1 - 0.50);
    for (const sx of [-6.6, -2.2, 2.2, 6.6]) {                 // 吊架：轨道 → 门扇
      B.box('KX_门吊架', M.alu, 0.05, 0.04, 0.50, sx, LEAF_H + 0.01, KX.Z1 - 0.25);
    }

    /* 状态灯只留**竖向**的两条（门洞两侧的红外光幕兼作指示灯）：
       横的那条 14 m 灯带已删 —— 它和导轨箱一起构成那条「屋檐」。 */

    /* 感应器 ×2：改成贴在横档玻璃上的薄片（0.14 × 0.06），
       不再是吊在门头下的方块。位置抬到 3.66 m，视线以上。 */
    for (const sx of [-2.4, 2.4]) {
      B.box('KX_感应器', M.alu, 0.14, 0.07, 0.05, sx, 3.66, KX.Z1 + 0.03);
      const l = new THREE.Mesh(new THREE.SphereGeometry(0.028, 10, 8), lensMat);
      l.position.set(sx, 3.66, KX.Z1 + 0.065);
      l.name = 'KX_感应器透镜';
      gPodium.add(l);
    }

    /* 红外光幕对射：门洞两边的细发光条，通高（防夹 + 开关门指示） */
    for (const sx of [FIX_L + 0.035, FIX_R - 0.035]) {
      const sc = new THREE.Mesh(new THREE.BoxGeometry(0.022, LEAF_H - 0.2, 0.022), lampMat);
      sc.position.set(sx, (LEAF_H - 0.2) / 2 + 0.1, DOOR_Z - 0.06);
      sc.name = 'KX_红外光幕';
      gPodium.add(sc);
    }

    /* 地面导向槽 + 不锈钢门槛（门扇下沿的拖鞋，银行门都有） */
    B.box('KX_地面导轨', M.mull, 14.6, 0.014, 0.10, 0, 0.009, DOOR_Z);
    B.box('KX_门槛', M.alu, 7.2, 0.022, 0.15, 0, 0.013, DOOR_Z);

    /* 门洞两侧竖框：把 7.2 m 净开口勾出来 */
    for (const sx of [FIX_L, FIX_R]) {
      B.box('KX_门框', M.alu, 0.14, 5.4, 0.20, sx, 2.7, KX.Z1 - 0.06);
    }

    autoDoor = {
      open: 0, target: 0, speed: 0.9, travel: TRAVEL,
      leaves, lampMat, lensMat,
      /** 每帧调：镜头靠近就滑开，走远自动关（45/52 m 滞回，边界不抖）。
       *  探测半径为什么不是实物的 1.5 m：孪生体里「人」就是相机本身，
       *  要等镜头贴到玻璃上才开门，等于永远看不到开门的样子。45 m 正好是
       *  「在广场上看设备」这个最常用机位的距离，一到这个机位门就在开。 */
      update(camera, dt) {
        const d = Math.hypot(camera.position.x, camera.position.z - KX.Z1);
        if (d < 45) this.target = 1;
        else if (d > 52) this.target = 0;

        const step = (this.speed / this.travel) * Math.min(dt, 0.05);
        this.open += Math.max(-step, Math.min(step, this.target - this.open));
        const k = this.open * this.open * (3 - 2 * this.open);   // smoothstep：起停更顺

        for (const L of this.leaves) L.g.position.x = L.x0 + L.dir * this.travel * k;

        const on = this.open > 0.03;
        this.lampMat.color.setHex(on ? 0x35f0c0 : 0xff5a5a);
        this.lensMat.color.setHex(on ? 0x35f0c0 : 0xff5a5a);
      },
    };

    /* 5.4 m 处原来是 19 × 0.22 × 0.55 的深色门头梁 —— 和雨棚一起，是同一视线
       高度上的两道横杠。降级成 0.10 m 铝横档：只做上下两片玻璃的收口，
       读起来是幕墙分缝，不再是一道「梁」。 */
    B.box('KX_门框', M.alu, 22.2, 0.10, 0.26, 0, 5.4, KX.Z1 + 0.18);

    /* 【第 153 轮 · 用户第二次反馈】雨棚（屋檐）整组删除。
       原来是 30 × 4.2 m、0.28 m 厚的深色铝板悬挑在 5.7 m 高，外挑 4.2 m ——
       站在广场平视，它正好横在视线上，把 16.8 m 高的大堂拦腰截成两半，
       是第一眼「看不到设备」的主因（用户原话：主要就是这个屋檐挡了视野）。
       连同它的四根拉杆、底下的 28 m 青色灯带一起拆干净，不做玻璃雨棚替代 ——
       玻璃虽然能透，但横梁和肋条仍然会切画面。拆完之后这一跨从地面到 16.8 m
       是一整片通透的橱窗。 */


    /* 大堂顶板（塔 A / 塔 B 各一块，中庭 22 m 敞开 = 天井） */
    B.box('KX_顶板', M.slab, KX.W, 0.55, KX.D, (KX.AX0 + KX.AX1) / 2, KX.POD + 0.28, 0);
    B.box('KX_顶板', M.slab, KX.W, 0.55, KX.D, (KX.BX0 + KX.BX1) / 2, KX.POD + 0.28, 0);
    /* 顶板下的吊顶格栅（12 道 × 2 塔） */
    for (const cx of [(KX.AX0 + KX.AX1) / 2, (KX.BX0 + KX.BX1) / 2]) {
      for (let i = 0; i < 12; i++) {
        B.box('KX_吊顶格栅', M.mull, KX.W - 3, 0.16, 0.10, cx, KX.POD - 0.45, KX.Z0 + 2.2 + i * 3.6);
      }
    }
    /* 天花灯膜 ×30（5 × 3 / 塔）：灯膜在吊顶格栅「之上」，从下看被格栅切成条，
       这是写字楼大堂最常见的天花做法。**只发光不照明**，设备受光不变。 */
    for (const cx of [(KX.AX0 + KX.AX1) / 2, (KX.BX0 + KX.BX1) / 2]) {
      for (let i = 0; i < 5; i++) {
        for (let j = 0; j < 3; j++) {
          const px = cx - 15 + i * 7.5;
          const pz = KX.Z0 + 6.5 + j * 15;
          B.box('KX_灯膜', M.warm, 5.6, 0.05, 5.6, px, KX.POD - 0.18, pz);
          /* 地面光池：把「灯照亮地面」画出来（加色圆片，合批成一个 mesh） */
          const gg = new THREE.PlaneGeometry(12, 12);
          gg.rotateX(-Math.PI / 2);
          gg.translate(px, 0.06, pz);
          B.geo('KX_光池', M.glow, gg);
        }
      }
    }

    /* 顶板边缘的灯槽（朝中庭打光，把天井勾出来） */
    for (const x of [KX.AX1 - 0.3, KX.BX0 + 0.3]) {
      B.box('KX_灯带', M.cyan, 0.10, 0.08, KX.D - 2, x, KX.POD - 0.42, 0);
    }

    /* 地面：大堂石材 106 × 43（贴在 y=0.004，设备站在上面） */
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(KX.X1 - KX.X0, KX.D), M.lobby);
    fl.rotation.x = -Math.PI / 2;
    fl.position.set(0, 0.004, 0);
    fl.receiveShadow = true;
    fl.name = 'KX_大堂地面';
    gPodium.add(fl);
    meshes.push(fl);

    /* 核心筒（电梯厅）×2：真实写字楼大堂后半部就是核心筒。没有它，16.8 m 通高
       的玻璃盒子里空无一物，从街上看就是一块黑 —— 有了核心筒 + 发光电梯门厅，
       大堂的进深与层高才读得出来。位置在 z = Z0 + 6，离设备 35 m。 */
    for (const cx of [(KX.AX0 + KX.AX1) / 2, (KX.BX0 + KX.BX1) / 2]) {
      B.box('KX_核心筒', M.slab, 15.0, KX.POD - 0.6, 10.0, cx, (KX.POD - 0.6) / 2, KX.Z0 + 6.0);
      /* 电梯厅发光墙（朝向大堂那一面） */
      B.box('KX_电梯厅墙', M.warm, 13.0, KX.POD - 3.4, 0.10, cx, (KX.POD - 3.4) / 2 + 0.4, KX.Z0 + 11.1);
      /* 电梯门洞（6 樘，深色） */
      for (let k = 0; k < 6; k++) {
        B.box('KX_电梯门', M.dark, 1.5, 2.9, 0.16, cx - 5.2 + k * 2.1, 1.45, KX.Z0 + 11.2);
      }
    }

    /* 柱网：8.4 m 一跨，只放在 |x| > 9 的两塔范围内（中院无柱） */
    for (const x of [-50.4, -42, -33.6, -25.2, -16.8, 16.8, 25.2, 33.6, 42, 50.4]) {
      for (const z of [-12.6, 12.6]) {
        B.cyl('KX_大堂柱', M.slab, 0.62, 0.62, KX.POD - 0.5, 14, x, (KX.POD - 0.5) / 2, z);
        B.box('KX_柱础', M.dark, 1.6, 0.10, 1.6, x, 0.05, z);
      }
    }

    /* 前台（x −30 一带，离设备 27 m） */
    B.box('KX_前台', M.wood, 11.0, 1.05, 1.6, -30, 0.53, 8.6);
    B.box('KX_台面', M.conc, 11.4, 0.08, 1.9, -30, 1.09, 8.6);
    B.box('KX_灯带', M.cyan, 10.6, 0.05, 0.04, -30, 0.10, 9.45);

    /* 中庭两侧的接待岛（对称，离设备 ≥ 12 m） */
    for (const s of [-1, 1]) {
      for (const dz of [-9.5, 9.5]) {
        B.box('KX_树池', M.conc, 3.2, 0.60, 3.2, s * 13.5, 0.30, dz);
        B.sphere('KX_叶a', M.leaf, 1.5, 9, s * 13.5, 2.0, dz);
        B.sphere('KX_叶b', M.leaf2, 1.1, 8, s * 13.5 + 1.0, 1.7, dz + 0.8);
        B.cyl('KX_树干', M.trunk, 0.14, 0.18, 1.6, 7, s * 13.5, 1.3, dz);
      }
    }

    /* 幕墙内侧的两道通长灯带（0.55 / 15.9）：从街上透过玻璃看是两条亮线，
       一眼能读出「18 m 通高大堂」的高度 —— 没有这两条线，大堂就是一坨黑。 */
    const pd = 0.55;
    for (const yy of [0.55, KX.POD - 0.9]) {
      B.box('KX_灯带', M.cyan, KX.X1 - KX.X0 - 1, 0.05, 0.05, 0, yy, KX.Z1 - pd);
      B.box('KX_灯带', M.cyan, KX.X1 - KX.X0 - 1, 0.05, 0.05, 0, yy, KX.Z0 + pd);
      B.box('KX_灯带', M.cyan, 0.05, 0.05, KX.D - 1, KX.X0 + pd, yy, 0);
      B.box('KX_灯带', M.cyan, 0.05, 0.05, KX.D - 1, KX.X1 - pd, yy, 0);
    }

    /* 中庭门头：横跨 22 m 的深色横梁 + 一道青色灯线，16.4 m 高。
       两塔之间的门洞如果没有这道「门楣」，从街上看就只是一条缝。 */
    B.box('KX_门头', M.dark, KX.GAP + 0.8, 0.58, 0.70, 0, KX.POD - 0.36, KX.Z1 - 0.30);
    B.box('KX_灯带', M.cyan, KX.GAP - 0.6, 0.10, 0.06, 0, KX.POD - 0.70, KX.Z1 - 0.02);
    B.box('KX_灯带', M.cyan, 0.10, 0.11, 0.06, -KX.GAP / 2 + 0.4, KX.POD - 0.62, KX.Z1 - 0.02);
    B.box('KX_灯带', M.cyan, 0.10, 0.11, 0.06, KX.GAP / 2 - 0.4, KX.POD - 0.62, KX.Z1 - 0.02);

    /* 中庭地面：3 个光池 + 设备展示区的发光边框 ——
       中庭上方是敞开的，没有天花灯，地面必须有光，否则从街上看就是一条黑缝。 */
    for (const dz of [-11, 0, 11]) {
      const gg = new THREE.PlaneGeometry(17, 17);
      gg.rotateX(-Math.PI / 2);
      gg.translate(0, 0.06, dz);
      B.geo('KX_光池', M.glow, gg);
    }
    for (const [w, d, x, z] of [[10.6, 0.22, 0, 5.5], [10.6, 0.22, 0, -5.5], [0.22, 11.2, 5.2, 0], [0.22, 11.2, -5.2, 0]]) {
      B.box('KX_展区边框', M.cyan, w, 0.045, Math.max(d, 0.22), x, 0.025, z);
    }

    /* 展区灯柱 ×4（±6.6 m）：设备四周的落地灯杆，远看是四个亮点 ——
       在 200 m 外一眼就能找到「中庭里那个展区」。离设备 6.6 m，不碰任何件。 */
    for (const [dx, dz] of [[-6.6, -6.6], [6.6, -6.6], [-6.6, 6.6], [6.6, 6.6]]) {
      B.box('KX_展区立柱', M.dark, 0.16, 4.3, 0.16, dx, 2.15, dz);
      B.box('KX_展区灯头', M.warm, 0.86, 0.14, 0.86, dx, 4.32, dz);
    }

    B.flush(gPodium, meshes);
  }

  /* ============ ④ 场地：广场 + 环路 + 树列 ============ */
  {
    const B = Bucket();
    const S = 450;      // 广场半宽（900 × 900；边缘落在雾的远端 430 m 之外，不会露出「盘子的边」）

    /* 广场铺装（y = 0，比大堂低 4 mm，边缘做台阶） */
    const pl = new THREE.Mesh(new THREE.PlaneGeometry(S * 2, S * 2, 1, 1), M.plaza);
    pl.rotation.x = -Math.PI / 2;
    pl.position.set(0, -0.02, 0);
    pl.receiveShadow = true;
    pl.name = 'KX_广场';
    gSite.add(pl);
    meshes.push(pl);

    /* 台帮 + 勒脚：**不能做实心台基** —— 实心盒 0..0.34 会把大堂地面（y=0.004）
       和设备的底板一起埋掉。改成沿外轮廓一圈 2.2 m 宽的石质台帮，楼内地面不动。
       幕墙勒脚把「玻璃底边 ↔ 地面」那条缝压住；前侧让开 19 m 入口。 */
    const pw = KX.X1 - KX.X0;
    B.box('KX_台帮', M.conc, pw + 4.4, 0.30, 2.2, 0, 0.15, KX.Z1 + 1.1);
    B.box('KX_台帮', M.conc, pw + 4.4, 0.30, 2.2, 0, 0.15, KX.Z0 - 1.1);
    B.box('KX_台帮', M.conc, 2.2, 0.30, KX.D, KX.X0 - 1.1, 0.15, 0);
    B.box('KX_台帮', M.conc, 2.2, 0.30, KX.D, KX.X1 + 1.1, 0.15, 0);
    B.box('KX_勒脚', M.conc, 43.5, 0.44, 0.42, -31.25, 0.22, KX.Z1 + 0.16);
    B.box('KX_勒脚', M.conc, 43.5, 0.44, 0.42, 31.25, 0.22, KX.Z1 + 0.16);
    B.box('KX_勒脚', M.conc, pw + 0.8, 0.44, 0.42, 0, 0.22, KX.Z0 - 0.16);
    B.box('KX_勒脚', M.conc, 0.42, 0.44, KX.D + 0.8, KX.X0 - 0.16, 0.22, 0);
    B.box('KX_勒脚', M.conc, 0.42, 0.44, KX.D + 0.8, KX.X1 + 0.16, 0.22, 0);

    /* 前广场的水景（3 道浅池，避开设备正前方视线中心？不 —— 正对入口更好看） */
    for (let i = 0; i < 3; i++) {
      B.box('KX_水池边', M.kerb, 26.0, 0.30, 7.0, 0, 0.15, 42 + i * 12);
      B.box('KX_水面', M.glass, 25.2, 0.06, 6.2, 0, 0.30, 42 + i * 12);
    }

    /* 旗杆 ×6（入口两侧） */
    for (const [x, z] of [[-22, 34], [-17, 34], [-12, 34], [12, 34], [17, 34], [22, 34]]) {
      B.cyl('KX_旗杆', M.mull, 0.08, 0.11, 12, 8, x, 6.0, z);
    }

    /* 场地环路：一条 14 m 宽的城市道路沿 z = 76 横过 */
    const rd = new THREE.Mesh(new THREE.PlaneGeometry(S * 2, 14), M.road);
    rd.rotation.x = -Math.PI / 2;
    rd.position.set(0, 0.02, 76);
    rd.receiveShadow = true;
    rd.name = 'KX_道路';
    gSite.add(rd);
    meshes.push(rd);
    /* 路缘 + 中央双黄线 + 车道虚线 */
    B.box('KX_路缘', M.kerb, S * 2, 0.20, 0.6, 0, 0.10, 76 - 7.3);
    B.box('KX_路缘', M.kerb, S * 2, 0.20, 0.6, 0, 0.10, 76 + 7.3);
    for (let i = -10; i <= 10; i++) {
      if (i === 0) continue;
      B.box('KX_车道线', M.conc, 5.0, 0.02, 0.16, i * 16, 0.03, 76 + 3.4);
      B.box('KX_车道线', M.conc, 5.0, 0.02, 0.16, i * 16, 0.03, 76 - 3.4);
    }
    B.box('KX_黄色线', M.mull, S * 2, 0.02, 0.14, 0, 0.03, 76 + 0.18);

    /* 路灯：沿道路两侧，12 m 间距 */
    for (let i = -10; i <= 10; i++) {
      const x = i * 16;
      for (const z of [76 - 9.2, 76 + 9.2]) {
        B.cyl('KX_灯杆', M.dark, 0.12, 0.16, 9.0, 8, x, 4.5, z);
        B.box('KX_灯具', M.dark, 1.6, 0.16, 0.42, x, 9.05, z + (z > 76 ? -0.6 : 0.6));
        B.box('KX_灯带', M.cyan, 1.3, 0.05, 0.28, x, 8.96, z + (z > 76 ? -0.6 : 0.6));
      }
    }

    /* 前广场树阵：3 排 × 9 棵，树池 3×3 */
    for (let r = 0; r < 3; r++) {
      for (let i = 0; i < 9; i++) {
        const x = -52 + i * 13, z = 30 + r * 13;
        if (Math.abs(x) < 16) continue;                 // 中轴 32 m 内一律不种，别挡中庭
        B.box('KX_树池', M.kerb, 3.0, 0.22, 3.0, x, 0.11, z);
        B.cyl('KX_树干', M.trunk, 0.20, 0.28, 3.2, 7, x, 1.6, z);
        B.sphere('KX_叶a', M.leaf, 2.3 + rnd() * 0.5, 9, x, 4.6, z);
        B.sphere('KX_叶b', M.leaf2, 1.7 + rnd() * 0.4, 8, x + 1.0, 3.7, z + 0.9);
        B.sphere('KX_叶a', M.leaf, 1.5, 8, x - 1.1, 3.9, z - 0.8);
      }
    }

    B.flush(gSite, meshes);
  }

  /* ============ ⑤ 周边：邻楼 + 远景街区 ============ */
  {
    const B = Bucket();

    /* 邻楼工厂：返回一个「玻璃塔 + 窗格贴图 + 顶部招牌」的体量 */
    /* 邻楼：**直接用灯格贴图做盒体**。
       第一版是「深色实心盒 + 里面套一层贴图盒」，贴图盒被外壳整个包住，
       远景里只剩几个黑方块。现在盒体本身就是贴图 + 一道女儿墙压顶。 */
    const neighbour = (x, z, w, d, h, rot) => {
      const t = innerTex.clone();
      t.needsUpdate = true;
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(Math.max(0.6, w / 42), Math.max(1, h / (KX.FH * 4)));
      t.offset.set(rnd(), 0);
      const mat = new THREE.MeshBasicMaterial({ map: t, toneMapped: false });
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      m.position.set(x, h / 2, z);
      if (rot) m.rotation.y = rot;
      m.castShadow = false; m.receiveShadow = false;
      m.name = 'KX_邻楼';
      gCtx.add(m);
      meshes.push(m);
      /* 顶盖 + 女儿墙 */
      B.box('KX_邻楼顶', M.slab, w + 0.3, 0.35, d + 0.3, x, h + 0.15, z, rot);
      B.box('KX_邻楼顶', M.conc, w + 0.5, 0.85, d + 0.5, x, h + 0.75, z, rot);
    };

    /* 右后：照片右侧那栋带「星光…」的塔（约 92 m，玻璃 + 密肋） */
    neighbour(172, 52, 34, 34, 92, 0);
    /* 再右：棕灰住宅 */
    neighbour(268, 96, 30, 30, 74, 0);
    /* 左后：三栋住宅（照片左边那组） */
    neighbour(-186, 158, 26, 26, 68, 0.12);
    neighbour(-262, 96, 24, 24, 62, 0);
    neighbour(-214, 34, 24, 24, 78, 0);
    /* 街道对面（z 远侧）：办公两栋 */
    neighbour(-158, 236, 40, 34, 60, 0);
    neighbour(196, 232, 36, 36, 72, 0);
    /* 大楼背后 */
    neighbour(-60, -168, 38, 34, 66, 0);
    neighbour(78, -186, 34, 34, 78, 0);

    B.flush(gCtx, meshes);
  }

  /* ============ ⑥ 环境状态：雾 / 网格 / 取景 ============ */
  if (viewer.grid) viewer.grid.visible = false;
  if (viewer.ring) viewer.ring.visible = false;
  /* 原来的 60×60 阴影承接面盖不住 350 m 的场地，换成大的（同一材质语义） */
  viewer.scene.traverse(o => {
    if (o.material && o.material.isShadowMaterial) o.visible = false;
  });
  const catcher = new THREE.Mesh(
    new THREE.PlaneGeometry(700, 700),
    new THREE.ShadowMaterial({ opacity: 0.34 })
  );
  catcher.rotation.x = -Math.PI / 2;
  catcher.position.y = 0.012;
  catcher.receiveShadow = true;
  catcher.name = 'KX_阴影承接';
  group.add(catcher);

  /* 雾放远：设备在 15 m 内（雾量 0，像素不变），90 m 外才压远景 */
  viewer.scene.fog = new THREE.Fog(0x0a1320, 110, 560);
  viewer.controls.maxDistance = 480;
  viewer.controls.minDistance = 0.6;

  console.log('[Twin] 恒温科技产教融合中心装配完成：双塔 42×43 m / 高 ' + KX.TOP_A + '·' + KX.TOP_B +
    ' m，净距 ' + KX.GAP + ' m，裙房 ' + KX.POD + ' m；' + meshes.length + ' 个网格');

  return {
    root: group,
    meshes,
    groups: { gTowerA, gTowerB, gPodium, gSite, gCtx },
    KX, GARDEN,
    door: autoDoor,             // viewer 的渲染循环每帧调 update(camera, dt)
    /* 【第 166 轮】双塔前立面的 LED 流动字幕（塔 A 一涂定芯 / 塔 B 智造恒温） */
    led: {
      screens: LED_SCREENS,
      update(dt) {
        for (const s of LED_SCREENS) ledTick(s, dt);
      },
    },
  };
}
