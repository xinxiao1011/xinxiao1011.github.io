/**
 * HMI 斜面控制面板 · 实体 1:1 重建（第 100 轮）
 * ---------------------------------------------------------------------------
 * 依据：用户提供的实体照片（1706×1279）。对照片做了「屏幕四角最小面积矩形 → 单应矩阵 →
 * 整幅透视校正」，在正视图上量出下列比例（以黑色面板宽 Wp 为 1）：
 *
 *   黑色面板整体          Wp × 0.663          （实测 1339 × 891 px，宽高比 1.50）
 *   黑色边框（bezel）     0.019 Wp             （26 px，哑光近黑）
 *   内部面板（overlay）   面板内缩 0.019       （深灰、微光泽）
 *   印刷浅灰边框           内缩 0.075 Wp       （100 px 细线，圆角）
 *      · 左上角为「让位 MCGS 商标」向下凹一级：凹 0.028 Wp（38 px），45° 斜切过渡
 *   屏幕                  0.729 Wp × 0.426 Wp  （976 × 571 px，宽高比 1.709 = 1024×600）
 *   四颗元件             右侧一列，列心距面板右缘 0.175 Wp，间距 0.26 面板高
 *      · 急停蘑菇头        Ø0.172 Wp（红帽 + 黄色底圈 + 白色复位双箭头）
 *      · 转换开关          Ø0.149 Wp 镀铬圈 + 黑色旋钮 + 侧向手柄
 *      · 绿色按钮          Ø0.149 Wp 镀铬圈 + 绿色圆顶
 *      · 红色按钮          Ø0.142 Wp 镀铬圈 + 暗红平头
 *
 * 功能映射（孪生体原来屏幕上有 3 个虚拟按钮，实体上没有，改由实体按钮承担）：
 *   绿按钮 → 启动    红按钮 → 暂停    急停蘑菇 → 复位    黑色转换开关 → 自动/手动（提示）
 * 屏幕只做状态显示，跟实机一样。
 *
 * 局部坐标：X = 面板横向（视觉右）、Y = 斜面向上、Z = 斜面法线（朝操作者）。
 */

/** 实体照片量出来的比例（全部以黑面板宽度 Wp = 1 归一） */
export const HMI_SPEC = {
  aspect: 1339 / 891,      // 面板宽高比 1.503
  bezel: 0.019,            // 黑边框宽 / Wp
  borderInset: 0.075,      // 印刷边框内缩 / Wp
  notchDrop: 0.028,        // 左上角凹口深度 / Wp
  notchEnd: 0.239,         // 凹口斜切结束处（距面板左缘 / Wp）
  chamfer: 0.029,          // 斜切水平长度 / Wp
  screenW: 0.729,          // 屏幕宽 / Wp
  screenAspect: 1024 / 600,
  screenDropY: 0.06,       // 屏幕中心相对面板中心下移（×面板高）
  colGap: 0.175,           // 元件列心距面板右缘 / Wp
  rowPitch: 0.26,          // 元件间距（×面板高）
  dia: { estop: 0.172, estopBase: 0.196, sel: 0.149, green: 0.149, red: 0.142 },
};

/**
 * 构建 HMI 面板（白色面板 + 黑色 HMI 本体 + 屏幕 + 右侧四颗实体元件）
 * @param {{THREE:Object, faceW:number, faceH:number}} o
 * @returns {{group:Object, canvas:HTMLCanvasElement, ctx:CanvasRenderingContext2D,
 *            screen:Object, buttons:Object[], orders:Array, hotspots:Array,
 *            setStatus:Function, setPhase:Function, setProgress:Function,
 *            setOrderStatus:Function, hitTest:Function, dispose:Function}}
 *   第 139 轮：屏幕升级为「任务指令屏」——orders 里是订单表（订单一），
 *   hotspots 是画布像素热区，hitTest(uvX, uvY) 由 viewer 的射线调用。
 */
export function createHmiConsole({ THREE, faceW = 0.742, faceH = 0.443 }) {
  const S = HMI_SPEC;
  const g = new THREE.Group();
  g.name = 'HMI_PANEL';

  // ---- 尺寸推导 -----------------------------------------------------------
  const WP = 0.560;                       // 黑面板宽（实体比例下正好铺满左侧 3/4）
  const HP = WP / S.aspect;               // ≈ 0.3726
  const BZ = WP * S.bezel;                // 黑边框宽 ≈ 0.0106
  const PLATE = 0.016;                    // 白色面板厚度（盖住机箱原有斜面细节）
  const panelLeft = -faceW / 2 + 0.010;
  const panelCx = panelLeft + WP / 2;
  const panelCy = 0.006;

  const SW = WP * S.screenW, SH = SW / S.screenAspect;
  const sCx = panelCx, sCy = panelCy - HP * S.screenDropY;

  // ---- 材质 ---------------------------------------------------------------
  // 注意：场景开了 ACES 色调映射 + 强主光（2.4），颜色会被显著提亮并去饱和，
  // 所以这里的基色都要比照片上看起来的**更深**一档，出图才落在正确的明度上。
  const M = {
    white: new THREE.MeshStandardMaterial({ color: 0xe9e8e4, roughness: 0.62, metalness: 0.02, name: 'HMI_白壳' }),
    bezel: new THREE.MeshStandardMaterial({ color: 0x0a0b0c, roughness: 0.85, metalness: 0.05, name: 'HMI_黑框' }),
    recess: new THREE.MeshStandardMaterial({ color: 0x030405, roughness: 0.95, metalness: 0.0, name: 'HMI_屏槽' }),
    chrome: new THREE.MeshStandardMaterial({ color: 0x6b6e73, roughness: 0.32, metalness: 1.0, name: 'HMI_镀铬' }),
    estopRed: new THREE.MeshStandardMaterial({ color: 0x6b100d, roughness: 0.46, metalness: 0.04, name: 'HMI_急停红', side: THREE.DoubleSide }),
    yellow: new THREE.MeshStandardMaterial({ color: 0xb0790a, roughness: 0.52, metalness: 0.05, name: 'HMI_急停黄' }),
    knobBlack: new THREE.MeshStandardMaterial({ color: 0x0d0f12, roughness: 0.50, metalness: 0.08, name: 'HMI_旋钮黑' }),
    green: new THREE.MeshStandardMaterial({ color: 0x0d5a24, roughness: 0.40, metalness: 0.04, name: 'HMI_绿钮' }),
    red: new THREE.MeshStandardMaterial({ color: 0x650f0b, roughness: 0.42, metalness: 0.04, name: 'HMI_红钮' }),
    mark: new THREE.MeshStandardMaterial({ color: 0xe8e8e6, roughness: 0.5, metalness: 0.0, name: 'HMI_白标' }),
  };

  const meshes = [];
  const add = (m, cn) => {
    m.userData.noBatch = true; m.userData.cn = cn; m.userData.hmiPart = true;
    m.castShadow = true; m.receiveShadow = true;
    g.add(m); meshes.push(m); return m;
  };
  // 圆柱默认轴向 +Y；这里全部要轴向 +Z（面板法线）
  const cyl = (r1, r2, h, seg = 40) => {
    const geo = new THREE.CylinderGeometry(r1, r2, h, seg);
    geo.rotateX(Math.PI / 2);
    return geo;
  };

  // ---- 1) 白色面板（实体上那层白色机箱面） --------------------------------
  const plate = new THREE.Mesh(new THREE.BoxGeometry(faceW, faceH, PLATE), M.white);
  plate.position.set(0, 0, PLATE / 2);
  add(plate, 'HMI 面板·白壳');

  // ---- 2) 黑色 HMI 本体 ---------------------------------------------------
  // 分四层，层间留 0.5~2 mm，避免小场景下深度缓冲打架：
  //   黑框 0.016~0.032 / 内层面 0.034 / 屏槽 0.0345~0.0365 / 屏幕 0.037
  const z0 = PLATE;                       // 面板前表面
  const bezelBox = new THREE.Mesh(new THREE.BoxGeometry(WP, HP, 0.016), M.bezel);
  bezelBox.position.set(panelCx, panelCy, z0 + 0.008);
  add(bezelBox, 'HMI 本体·黑框');

  // ---- 3) 内部面板（深灰光泽面：印刷边框 + MCGS 商标都画在贴图上） --------
  const ovW = WP - 2 * BZ, ovH = HP - 2 * BZ;
  const ovCv = document.createElement('canvas');
  ovCv.width = 1024; ovCv.height = Math.round(1024 * ovH / ovW);
  const ovTex = new THREE.CanvasTexture(ovCv);
  ovTex.colorSpace = THREE.SRGBColorSpace; ovTex.anisotropy = 8;
  const overlay = new THREE.Mesh(
    new THREE.PlaneGeometry(ovW, ovH),
    new THREE.MeshStandardMaterial({ map: ovTex, roughness: 0.40, metalness: 0.0, name: 'HMI_面板面' }));
  overlay.position.set(panelCx, panelCy, z0 + 0.0180);
  add(overlay, 'HMI 面板面');

  // ---- 4) 屏幕：黑色屏槽 + LCD -------------------------------------------
  const slot = new THREE.Mesh(new THREE.BoxGeometry(SW + 0.012, SH + 0.012, 0.002), M.recess);
  slot.position.set(sCx, sCy, z0 + 0.0195);
  add(slot, 'HMI 屏槽');

  const cv = document.createElement('canvas');
  cv.width = 1024; cv.height = 600;
  const ctx = cv.getContext('2d');
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const screen = new THREE.Mesh(
    new THREE.PlaneGeometry(SW, SH),
    new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
  screen.position.set(sCx, sCy, z0 + 0.0212);
  screen.userData.hmiScreen = true;               // 点屏幕 = 启动流程（沿用原引导文案）
  screen.userData.noBatch = true; screen.userData.cn = 'HMI 屏幕'; screen.userData.hmiPart = true;
  g.add(screen); meshes.push(screen);

  // ---- 5) 右侧四颗实体元件 ------------------------------------------------
  const colX = panelCx + WP / 2 + WP * S.colGap;
  const pitch = HP * S.rowPitch;
  const rowY = [1.5, 0.5, -0.5, -1.5].map(k => panelCy - 0.004 + k * pitch);
  const buttons = [];

  const pushBtn = (mesh, key, cn) => {
    mesh.userData.hmiBtn = key; mesh.userData.cn = cn;
    g.add(mesh); meshes.push(mesh); buttons.push(mesh);
  };

  // (a) 急停蘑菇头
  {
    const rMush = WP * S.dia.estop / 2;      // 红帽半径
    const rBase = WP * S.dia.estopBase / 2;  // 黄色底圈半径
    const yBase = 0.008;
    const base = new THREE.Mesh(cyl(rBase, rBase, 0.016), M.yellow);
    base.position.set(colX, rowY[0], z0 + 0.008);
    add(base, '急停·黄底圈');
    base.userData.hmiBtn = 'reset';

    // 蘑菇帽：LatheGeometry 剖面（r, z）→ 圆角边 + 平顶
    const prof = [
      [0.000, 0.030], [0.030, 0.030], [0.041, 0.0285], [rMush * 0.94, 0.0255],
      [rMush, 0.018], [rMush, 0.004], [rMush * 0.96, 0.000], [0.000, 0.000],
    ].map(p => new THREE.Vector2(p[0], p[1]));
    const capGeo = new THREE.LatheGeometry(prof, 48);
    capGeo.rotateX(Math.PI / 2);              // 剖面 z → 世界 +Z
    const cap = new THREE.Mesh(capGeo, M.estopRed);
    cap.position.set(colX, rowY[0], z0 + 0.016);
    add(cap, '急停·红蘑菇帽');

    // 白色「复位双箭头」：画在透明贴图上，贴在帽顶（实体上就是这个旋转复位符号）
    const aCv = document.createElement('canvas'); aCv.width = aCv.height = 256;
    const a = aCv.getContext('2d');
    a.strokeStyle = '#f2f2f0'; a.fillStyle = '#f2f2f0';
    a.lineCap = 'butt'; a.lineWidth = 15;
    const RR = 76, CX = 128, CY = 128;
    // 两段圆弧（上半 / 下半），各留 30% 缺口
    a.beginPath(); a.arc(CX, CY, RR, Math.PI, 1.82 * Math.PI, false); a.stroke();
    a.beginPath(); a.arc(CX, CY, RR, 0, 0.82 * Math.PI, false); a.stroke();
    // 弧末端的箭头：沿切线方向（屏幕坐标 y 向下，角度增大 = 顺时针）
    const head = (ang) => {
      const px = CX + RR * Math.cos(ang), py = CY + RR * Math.sin(ang);
      const tx = -Math.sin(ang), ty = Math.cos(ang);      // 切向
      const nx = Math.cos(ang), ny = Math.sin(ang);       // 径向
      a.beginPath();
      a.moveTo(px + tx * 26, py + ty * 26);
      a.lineTo(px + nx * 19, py + ny * 19);
      a.lineTo(px - nx * 19, py - ny * 19);
      a.closePath(); a.fill();
    };
    head(1.82 * Math.PI); head(0.82 * Math.PI);
    const aTex = new THREE.CanvasTexture(aCv);
    aTex.colorSpace = THREE.SRGBColorSpace;
    const mark = new THREE.Mesh(new THREE.CircleGeometry(rMush * 0.90, 40),
      new THREE.MeshBasicMaterial({ map: aTex, transparent: true, toneMapped: false, depthWrite: false }));
    mark.position.set(colX, rowY[0], z0 + 0.0475);
    // 这颗贴图圆盘挡在蘑菇帽前面，射线会先打到它 —— 必须同样带上 hmiBtn，
    // 否则点急停会被它吞掉（表现为「点了没反应」）
    mark.userData.hmiBtn = 'reset'; mark.userData.cn = '急停复位';
    mark.userData.noBatch = true; mark.userData.hmiPart = true;
    g.add(mark); meshes.push(mark);

    pushBtn(cap, 'reset', '急停复位');
  }

  // (b) 转换开关：镀铬圈 + 黑色旋钮 + 侧向手柄
  {
    const rCol = WP * S.dia.sel / 2;
    const collar = new THREE.Mesh(cyl(rCol * 0.92, rCol, 0.020, 36), M.chrome);
    collar.position.set(colX, rowY[1], z0 + 0.010);
    add(collar, '转换开关·镀铬圈');
    collar.userData.hmiBtn = 'auto';

    const knob = new THREE.Mesh(cyl(rCol * 0.72, rCol * 0.74, 0.016, 32), M.knobBlack);
    knob.position.set(colX, rowY[1], z0 + 0.027);
    add(knob, '转换开关·旋钮');

    const lever = new THREE.Mesh(new THREE.BoxGeometry(rCol * 1.30, rCol * 0.40, 0.013), M.knobBlack);
    lever.position.set(colX + rCol * 0.70, rowY[1] - rCol * 0.10, z0 + 0.027);
    lever.rotation.z = -0.16;
    add(lever, '转换开关·手柄');

    const tick = new THREE.Mesh(new THREE.BoxGeometry(rCol * 0.10, rCol * 0.34, 0.002), M.mark);
    tick.position.set(colX + rCol * 0.34, rowY[1] - rCol * 0.50, z0 + 0.0344);
    tick.userData.noBatch = true; tick.userData.hmiPart = true;
    g.add(tick); meshes.push(tick);

    pushBtn(knob, 'auto', '自动/手动');
  }

  // (c)(d) 绿 / 红按钮：镀铬圈 + 圆顶
  const pushBtnDom = (rowI, colorMat, diaKey, key, cn) => {
    const r = WP * S.dia[diaKey] / 2;
    const collar = new THREE.Mesh(cyl(r * 0.92, r, 0.020, 36), M.chrome);
    collar.position.set(colX, rowY[rowI], z0 + 0.010);
    add(collar, cn + '·镀铬圈');
    collar.userData.hmiBtn = key;   // 整颗按钮（含镀铬圈）都可点

    const cap = new THREE.Mesh(cyl(r * 0.62, r * 0.64, 0.011, 32), colorMat);
    cap.position.set(colX, rowY[rowI], z0 + 0.0235);
    add(cap, cn + '·按钮帽');

    // 半球朝 +Z：绕 X 转 +90° 才是 +Y→+Z（-90° 会朝面板里面，看不见）
    const domeGeo = new THREE.SphereGeometry(r * 0.62, 28, 12, 0, Math.PI * 2, 0, Math.PI / 2);
    domeGeo.rotateX(Math.PI / 2);
    domeGeo.scale(1, 1, 0.40);
    const dome = new THREE.Mesh(domeGeo, colorMat);
    dome.position.set(colX, rowY[rowI], z0 + 0.0290);
    add(dome, cn + '·圆顶');

    pushBtn(dome, key, cn);
    pushBtn(cap, key, cn);
  };
  pushBtnDom(2, M.green, 'green', 'start', '启动');
  pushBtnDom(3, M.red, 'red', 'stop', '暂停');

  // ---- 6) 画面绘制 -------------------------------------------------------
  function drawOverlay() {
    const W = ovCv.width, H = ovCv.height, c = ovCv.getContext('2d');
    // 面板底色：深灰，带一点竖向渐变（实体上这块是光泽面）
    const bg = c.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#1a1c1f');
    bg.addColorStop(0.45, '#131518');
    bg.addColorStop(1, '#0e0f11');
    c.fillStyle = bg; c.fillRect(0, 0, W, H);

    // 印刷边框：内缩 = (borderInset - bezel) × 面板宽，换算成 overlay 像素
    const px = W / ovW;                                  // 每米像素
    const insetM = (S.borderInset - S.bezel) * WP;       // 距 overlay 边缘
    const i = insetM * px;
    const notDropM = S.notchDrop * WP, chamfM = S.chamfer * WP;
    const notchEndM = (S.notchEnd - S.bezel) * WP;
    const yTop = i, yNotch = i + notDropM * px;
    const xNotchEnd = Math.max(i + 8, notchEndM * px);
    const xChamf = xNotchEnd + chamfM * px;

    c.strokeStyle = '#cfd3d8'; c.lineWidth = Math.max(2, W * 0.0026);
    c.lineJoin = 'round';
    // 用一条路径画「左上角带凹口」的圆角矩形（凹口在左上，其余三角圆角）
    const R = W * 0.038;                                  // 圆角半径
    c.beginPath();
    c.moveTo(xNotchEnd, yNotch);                          // 凹口横线右端
    c.lineTo(xChamf, yTop);                               // 45° 斜切上行
    c.lineTo(W - i - R, yTop);
    c.quadraticCurveTo(W - i, yTop, W - i, yTop + R);
    c.lineTo(W - i, H - i - R);
    c.quadraticCurveTo(W - i, H - i, W - i - R, H - i);
    c.lineTo(i + R, H - i);
    c.quadraticCurveTo(i, H - i, i, H - i - R);
    c.lineTo(i, yNotch);
    c.lineTo(xNotchEnd, yNotch);
    c.stroke();

    // MCGS 商标：落在凹口里、紧贴凹口横线上方
    const mcgsX = (0.129 - S.bezel) * WP * px;            // 距 overlay 左
    const mcgsY = yNotch - notDropM * px * 0.18;
    c.fillStyle = '#c9ced4';
    c.font = `600 ${Math.round(W * 0.0335)}px "Segoe UI", "Helvetica Neue", Arial, sans-serif`;
    c.textAlign = 'left'; c.textBaseline = 'alphabetic';
    const txt = 'MCGS';
    let x = mcgsX;
    // 加宽字距（实体上四个字母排得很开）
    for (const ch of txt) { c.fillText(ch, x, mcgsY); x += c.measureText(ch).width + W * 0.0125; }
    ovTex.needsUpdate = true;
  }

  /* ---------------- 任务指令屏 ----------------
   * 【第 139 轮】屏幕从「只显示状态」升级为**任务指令屏**：
   *   ① 顶部标题条（与截图一致：蓝块 + 产线流程控制）；
   *   ② 中部「任务指令」列表 —— 本机只排一个订单「订单一」，它就是要跑的十段全流程；
   *   ③ 整张卡片（含右侧按钮）都是热区：射线 → uv → 画布像素 → 矩形判定，见 hitTest；
   *   ④ 下部「待机 / 运行中」大字 + 总进度条 + 底部三只状态指示（沿用截图版式）。
   */
  const ORDERS = [{
    id: 'order-1',
    code: '#A-001',
    name: '订单一',
    desc: '夹爪取盒 → 点胶贴装 → 加热保温 → 扣盖 → 成品下线',
    meta: '10 道工序 · 标准节拍 10:00',
  }];

  /** 屏幕唯一状态源：所有绘制都从它推导，render() 全量重绘 */
  const SCR = {
    orderId: ORDERS[0].id,
    status: 'idle',      // idle | running | paused | done
    stage: '',
    segText: '',
    phase: '',
    p: 0,                // 总进度 0~1
    elapsed: 0,
    dur: 600,
  };

  /* 画布局（1024×600 画布像素）。热区与绘制共用同一份坐标 ——
   * 「看到哪」＝「点到哪」，不会出现按钮画在这儿、热区在那儿。 */
  const L = {
    icon: [46, 40, 26, 26],
    card: [46, 150, 932, 128],
    btn: [792, 174, 166, 78],
    bar: [128, 430, 768, 14],
    chipsY: 490,
  };
  const CARD = { x: L.card[0], y: L.card[1], w: L.card[2], h: L.card[3] };

  const STATUS_LOOK = {
    idle:    { text: '待机',   color: '#e8eef6' },
    running: { text: '运行中', color: '#5ee08a' },
    paused:  { text: '已暂停', color: '#ffc451' },
    done:    { text: '已完成', color: '#7fd8f7' },
  };

  const hhmmss = (t) => {
    const s = Math.max(0, Math.round(t || 0));
    const m = Math.floor(s / 60), r = s % 60;
    return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
  };

  function rr(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  /** 按当前 font 把文字截到 maxW 以内，超出补省略号（阶段标签长短差很多） */
  function clip(text, maxW) {
    let s = String(text || '');
    if (ctx.measureText(s).width <= maxW) return s;
    while (s.length > 1 && ctx.measureText(s + '…').width > maxW) s = s.slice(0, -1);
    return s + '…';
  }

  function render() {
    const W = 1024, H = 600;
    ctx.clearRect(0, 0, W, H);

    // —— 屏底：接近黑的深蓝，屏幕点亮但不刺眼 ——
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#07101a');
    bg.addColorStop(1, '#0b1723');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);

    // —— 顶部标题条 ——
    ctx.fillStyle = '#1d9fd4';
    ctx.fillRect(L.icon[0], L.icon[1], L.icon[2], L.icon[3]);
    ctx.fillStyle = '#7fd8f7';
    ctx.font = 'bold 44px "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillText('产线流程控制', 92, 55);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#2f6f8f';
    ctx.font = 'bold 24px "Microsoft YaHei", sans-serif';
    ctx.fillText(`${ORDERS[0].code}   ${hhmmss(SCR.elapsed)} / ${hhmmss(SCR.dur)}`, 978, 56);
    ctx.fillStyle = '#12324a';
    ctx.fillRect(40, 108, W - 80, 2);

    // —— 「任务指令」分区标题 ——
    ctx.textAlign = 'left';
    ctx.fillStyle = '#5a7b90';
    ctx.font = 'bold 24px "Microsoft YaHei", sans-serif';
    ctx.fillText('任务指令', 52, 130);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#33586d';
    ctx.font = '22px "Microsoft YaHei", sans-serif';
    const headTag = SCR.status === 'idle' ? '点击卡片下发订单'
      : SCR.status === 'running' ? '订单执行中'
      : SCR.status === 'paused' ? '订单已暂停'
      : '订单已完成';
    ctx.fillText(headTag, 972, 130);

    // —— 订单卡 ——
    const live = SCR.status === 'running' || SCR.status === 'paused';
    const cardBg = ctx.createLinearGradient(0, CARD.y, 0, CARD.y + CARD.h);
    cardBg.addColorStop(0, live ? '#0f2a3a' : '#0e2233');
    cardBg.addColorStop(1, '#08151f');
    rr(CARD.x, CARD.y, CARD.w, CARD.h, 10);
    ctx.fillStyle = cardBg; ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = live ? '#2ecc71' : (SCR.status === 'done' ? '#1d9fd4' : '#1d4a63');
    ctx.stroke();
    ctx.fillStyle = live ? '#2ecc71' : '#1d9fd4';
    rr(CARD.x, CARD.y + 14, 8, CARD.h - 28, 4); ctx.fill();

    // 订单名 + 编号 / 节拍
    ctx.textAlign = 'left';
    ctx.fillStyle = '#eaf4ff';
    ctx.font = 'bold 52px "Microsoft YaHei", sans-serif';
    ctx.fillText(ORDERS[0].name, CARD.x + 40, CARD.y + 54);
    const nameW = ctx.measureText(ORDERS[0].name).width;
    ctx.fillStyle = '#5f8ba3';
    ctx.font = '22px "Microsoft YaHei", sans-serif';
    ctx.fillText(`—  ${ORDERS[0].meta}`, CARD.x + 40 + nameW + 14, CARD.y + 56);

    // 工序摘要（截到按钮左侧，绝不压到按钮）
    ctx.fillStyle = '#7fa8bf';
    ctx.font = '23px "Microsoft YaHei", sans-serif';
    ctx.fillText(clip(ORDERS[0].desc, L.btn[0] - (CARD.x + 42) - 20), CARD.x + 42, CARD.y + 104);

    // 右侧执行按钮（视觉引导；热区是整张卡）
    const btnTxt = SCR.status === 'running' ? '● 运行中'
      : SCR.status === 'paused' ? '❚❚ 已暂停'
      : SCR.status === 'done' ? '▶ 再执行'
      : '▶ 执行';
    const btnLook = SCR.status === 'running' ? { bg: '#0f3a24', bd: '#2ecc71', fg: '#a9f5c4' }
      : SCR.status === 'paused' ? { bg: '#3a2f10', bd: '#ffc451', fg: '#ffe3a3' }
      : { bg: '#10496a', bd: '#1d9fd4', fg: '#d8f2ff' };
    rr(L.btn[0], L.btn[1], L.btn[2], L.btn[3], 10);
    ctx.fillStyle = btnLook.bg; ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = btnLook.bd; ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = btnLook.fg;
    ctx.font = 'bold 30px "Microsoft YaHei", sans-serif';
    ctx.fillText(btnTxt, L.btn[0] + L.btn[2] / 2, L.btn[1] + L.btn[3] / 2 + 1);

    // —— 大字状态 ——
    const look = STATUS_LOOK[SCR.status] || STATUS_LOOK.idle;
    ctx.textAlign = 'center';
    ctx.fillStyle = look.color;
    ctx.font = 'bold 66px "Microsoft YaHei", sans-serif';
    ctx.fillText(look.text, 512, 348);

    // 副行：运行中显示流程 / 段号 / 当前动作，其余显示引导
    let sub;
    if (SCR.status === 'running' || SCR.status === 'paused') {
      sub = [SCR.stage, SCR.segText, SCR.phase].filter(Boolean).join(' · ') || '订单执行中';
    } else if (SCR.status === 'done') {
      sub = '订单完成 · 盒子已下线到成品桥末端';
    } else {
      sub = '等待任务指令 · 点击「订单一」开始执行十段流程';
    }
    ctx.font = '26px "Microsoft YaHei", sans-serif';
    ctx.fillStyle = (SCR.status === 'running' || SCR.status === 'paused') ? '#9fc4d8' : '#5a7b90';
    ctx.fillText(clip(sub, 900), 512, 406);

    // —— 总进度条 ——
    const barX = L.bar[0], barY = L.bar[1], barW = L.bar[2], barH = L.bar[3];
    rr(barX, barY, barW, barH, 7);
    ctx.fillStyle = '#10293a'; ctx.fill();          // 槽底要看得见，否则全空时像一条下划线
    ctx.lineWidth = 1.5; ctx.strokeStyle = '#1b4a63'; ctx.stroke();
    if (SCR.p > 0.001) {
      const fw = Math.max(6, (barW - 4) * Math.min(1, SCR.p));
      const fg = ctx.createLinearGradient(barX, 0, barX + barW, 0);
      fg.addColorStop(0, '#1d9fd4');
      fg.addColorStop(1, SCR.status === 'running' ? '#5ee08a' : '#7fd8f7');
      rr(barX + 2, barY + 2, fw, barH - 4, 6);
      ctx.fillStyle = fg; ctx.fill();
    }
    ctx.textAlign = 'right';
    ctx.fillStyle = '#7fa8bf';
    ctx.font = 'bold 22px "Microsoft YaHei", sans-serif';
    ctx.fillText(`${Math.round(SCR.p * 100)}%`, 978, barY + barH / 2);

    // —— 操作提示（实体上没有屏幕按钮，操作全在右侧硬件上） ——
    ctx.textAlign = 'center';
    ctx.fillStyle = '#5a7b90';
    ctx.font = '24px "Microsoft YaHei", sans-serif';
    ctx.fillText('右侧硬件：绿键启动 · 红键暂停 · 急停复位 · 旋钮自动/手动', 512, 468);

    // —— 底部三只状态指示 ——
    const chips = [
      ['急停', SCR.status === 'paused' ? '#c0392b' : '#3d5566'],
      ['运行', (SCR.status === 'running' || SCR.status === 'done') ? '#2ecc71' : '#3d5566'],
      ['报警', '#3d5566'],
    ];
    const cw = 150, gap = 40, total = chips.length * cw + (chips.length - 1) * gap;
    let cx0 = (W - total) / 2;
    for (const [label, col] of chips) {
      ctx.fillStyle = '#0d1c28';
      ctx.fillRect(cx0, L.chipsY, cw, 62);
      ctx.fillStyle = col;
      ctx.fillRect(cx0 + 12, L.chipsY + 20, 22, 22);
      ctx.fillStyle = '#8fb0c4';
      ctx.font = 'bold 30px "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(label, cx0 + 46, L.chipsY + 32);
      cx0 += cw + gap;
    }

    // —— 玻璃反光：左上角一道很淡的斜向高光 + 一圈亮边，让它读起来是块 LCD 而不是贴纸 ——
    const sh = ctx.createLinearGradient(0, 0, W * 0.62, H * 0.9);
    sh.addColorStop(0, 'rgba(255,255,255,0.10)');
    sh.addColorStop(0.45, 'rgba(255,255,255,0.035)');
    sh.addColorStop(1, 'rgba(255,255,255,0.00)');
    ctx.fillStyle = sh; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = 'rgba(180,200,220,0.16)';
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, W - 2, H - 2);

    tex.needsUpdate = true;
  }

  /* ---------------- 对外接口 ---------------- */
  /** 旧口径（viewer 的 #updateHmiPanel）：只切整屏状态 */
  function setStatus(text, state = 'reset') {
    const t = String(text || '');
    if (state === 'stop') SCR.status = 'paused';
    else if (state === 'start' || state === 'run') SCR.status = 'running';
    else if (t.indexOf('完成') >= 0) { SCR.status = 'done'; SCR.p = 1; }
    else { SCR.status = 'idle'; SCR.p = 0; }
    if (SCR.status === 'idle' || SCR.status === 'done') { SCR.stage = ''; SCR.segText = ''; SCR.phase = ''; }
    render();
  }

  /** 运行中的段信息（onPhase / onTurn 调用） */
  function setPhase(stageName, segText, label) {
    SCR.status = 'running';
    SCR.stage = stageName || '';
    SCR.segText = segText || '';
    SCR.phase = label || '';
    render();
  }

  /** 总进度（viewer 渲染循环里按 ~10 Hz 调，避免每帧上传 1024×600 纹理） */
  function setProgress(p, opt = {}) {
    SCR.p = Math.max(0, Math.min(1, p || 0));
    if (opt.elapsed != null) SCR.elapsed = opt.elapsed;
    if (opt.dur != null) SCR.dur = opt.dur;
    render();
  }

  function setOrderStatus(st) {
    if (st) SCR.status = st;
    render();
  }

  /** 屏幕命中测试：uv（three.js 射线给的原生 uv，原点在左下）→ 订单 id / null */
  function hitTest(u, v) {
    if (u == null || v == null) return null;
    const x = u * 1024, y = (1 - v) * 600;
    if (x >= CARD.x && x <= CARD.x + CARD.w && y >= CARD.y && y <= CARD.y + CARD.h) return SCR.orderId;
    return null;
  }

  drawOverlay();
  render();

  return {
    group: g, meshes, canvas: cv, ctx, screen, buttons,
    setStatus, setPhase, setProgress, setOrderStatus, hitTest,
    orders: ORDERS,
    /** 屏幕状态快照（自检 / QA 用） */
    get screenState() { return { ...SCR }; },
    /** 热区（画布像素），供自检核对「画在这儿 = 点这儿」 */
    hotspots: [{ id: ORDERS[0].id, x: CARD.x, y: CARD.y, w: CARD.w, h: CARD.h }],
    /** 面板黑框的 2D 范围（局部系），供自检用 */
    layout: { WP, HP, BZ, SW, SH, panelCx, panelCy, colX, rowY, z0 },
    dispose() { ovTex.dispose(); tex.dispose(); },
  };
}
