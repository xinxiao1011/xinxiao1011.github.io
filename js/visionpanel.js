import * as THREE from 'three';

/**
 * VisionPanel —— 视觉识别投影面板（第 141 轮）
 * ================================================================
 * 用户口径：在 3D 视口**右上角**做一块投影面板，把流程里「摄像头扫描识别」那几段的
 * **实时画面**投影出来，并给出「识别成功 / 识别失败」判断。
 *
 * 做法（为什么不另开一个 WebGLRenderer）：
 *   全场 247 部件 / 165 万面，再开一个渲染器意味着几何与纹理要在第二个 GL 上下文里
 *   重传一遍（显存翻倍）。这里用**同一个渲染器 + scissor 裁剪区**做画中画：
 *   主视图照常整屏渲染，随后只把「面板取景窗」那一小块矩形再渲染一遍（换一个相机）。
 *   面板的取景窗在 DOM 上留成**透明**，下面露出的就是这块画中画。
 *
 * 相机位姿全部按实物的实测包围盒定的（tools/qa/probe141b.js）：
 *   CAM-1（工作台_工装67）头部底面 y 2.550，机身 x 0.987~1.106 / z 0.700~0.820
 *                          → 镜头 (1.046, 2.545, 0.760)，朝带面中线 (0.916, 2.030, 0.769)
 *   CAM-2（工作台_工装41）镜头底 2.4092，轴线 x 0.0119
 *                          → 镜头 (0.0119, 2.404, 2.178)，正下方 2.100
 * 相机是**固定机位**（真实相机不会跟着件跑），件自己走进画面 —— 这也是它像"实拍"的原因。
 *
 * 【第 169 轮】下面的 pos / aim / up 一律是**设备坐标**（= DEVICE_RIG 的局部系），
 *   实际使用时由 #ensureCameras() 乘上 rig 的世界矩阵换算成世界坐标。别直接拿去当
 *   世界坐标用 —— 第 151 轮整机掉头 −90° 后，那样会让镜头对着台面而不是带面上的盒子。
 */

/* 两路摄像头：位置 / 对准点 / 视场角 */
const CAMS = {
  'CAM-1': {
    name: '视觉相机 CAM-1',
    node: '工作台_工装67',
    pos: [1.0460, 2.5450, 0.7600],
    aim: [0.9160, 2.0670, 0.7600],
    fov: 34,
    up: [0, 1, 0],
    near: 0.06,
    spec: '500 万像素 · 8 mm',
  },
  'CAM-2': {
    name: '摄像头2 CAM-2',
    node: '工作台_工装41',
    pos: [0.0119, 2.4040, 2.1780],
    aim: [0.0119, 2.1300, 2.1770],
    fov: 44,
    up: [0, 0, 1],
    near: 0.17,          // 壳体底面在镜头上方 10 mm，但它是一块 φ200 的大法兰 ——
                         // near 太小只裁掉中心一小块，四周会形成一个圆环糊在画面上
    spec: '200 万像素 · 6 mm',
  },
};

/**
 * 四个扫描窗口 —— 与 flowaction.js 里 `isScan` 的判定**逐字对应**
 * （s0/seg9、s1/seg16、s3/seg8、s9/seg3）。stage 是内部索引，0 = 流程一。
 * 【第 169 轮修】芯片这一路原本写的是 seg15，错开一段：SEGS2[15] 是「释放抬升」，
 *   吸盘还压在芯片正上方，CAM-1 上半幅全是白色法兰；真正的识别段是 SEGS2[16]
 *   「摄像头识别芯片」（臂已抬到位、让开镜头）。两侧同时改到 16，段表与判定重新对齐。
 */
const SPOTS = [
  { stage: 0, seg: 9, cam: 'CAM-1', obj: 'box', name: '盒体', line: '流程一 · 上料识别' },
  { stage: 1, seg: 16, cam: 'CAM-1', obj: 'chip', name: '芯片', line: '流程二 · 芯片识别' },
  { stage: 3, seg: 8, cam: 'CAM-1', obj: 'heat', name: '散热器', line: '流程四 · 散热器识别' },
  { stage: 9, seg: 3, cam: 'CAM-2', obj: 'box', name: '成品盒', line: '流程十 · 成品识别' },
];

/* 判定结果停留时长（秒）：识别完不立刻黑屏，让「识别成功」在画面上停一会儿 */
const HOLD = 2.0;

export class VisionPanel {
  constructor(viewer) {
    this.viewer = viewer;
    this.stage = viewer.stage;
    this.mode = 'idle';        // idle | live | ok | ng
    this.spot = null;          // 当前扫描窗口
    this.camKey = 'CAM-1';
    this.cam = new THREE.PerspectiveCamera(36, 4 / 3, 0.02, 60);
    this.cam.matrixAutoUpdate = true;
    this.cameras = {};
    this._rigRef = undefined;   // 已按哪个 DEVICE_RIG 烘过机位（见 #ensureCameras）
    this.#ensureCameras();
    this.hold = 0;             // 判定结果停留计时
    this.verdict = null;       // { ok, msg, conf }
    this.manual = null;        // 手动预览的摄像头（调试用，不受流程限制）
    this._ngT = 0;             // 演示 NG 态剩余秒数（__vision.demoNG()）
    this._rect = null;         // 取景窗在 stage 内的矩形（CSS px）
    this._dirty = true;
    this._live = false;
    this.#build();
    this.#bindResize();
  }

  /* ======================= 机位：设备坐标 → 世界坐标 =======================
   * 【第 169 轮修】用户反馈：所有「摄像头识别」段，画面里只有台面的拉丝纹，
   * 扫描框落在带面外的空台面上（识别必然出错）。
   *
   * 根因：CAMS 里的 pos / aim 全是**设备坐标**（第 141 轮实测时设备在世界原点、
   * 零旋转，两者相等，所以当时直接当世界坐标用）。第 151 轮 `#rigDevice()` 把整机
   * 绕 Y 转了 −90°（映射 (x,z) → (−z, x)），件都被收进 DEVICE_RIG 一起转走，而这组
   * 相机常量没跟着转 —— 镜头还停在**掉头前**的位置。
   *   掉头前：镜头 (1.046, 2.545, 0.760) 对着带面落盒点 (0.916, 2.067, 0.760)；
   *   掉头后：盒子实际停在 (−0.760, 2.009~2.135, 0.916)，
   *           而镜头仍在 (1.046, …)，两者水平相距 1.9 m → 画面里只剩台面，
   *           目标件投到 NDC 的 y 高达 5.69（帧外 4 倍画面高），所以判定全 NG。
   *
   * 修法：机位不再写死世界坐标，改成**每次按当前 DEVICE_RIG 的世界矩阵现算**
   * （构造时 rig 还没建，先按世界坐标烘一次；第一帧 update 时 rig 已就位，再烘一次）。
   * 这样以后整机再怎么转、平移，摄像头都自动跟着走，不用再回来改数值。
   * `up` 是方向向量，用 transformDirection（不含平移），否则俯视相机会被平移量带歪。
   * ======================================================================= */
  #ensureCameras() {
    const rig = this.viewer.deviceRig || null;
    if (this._rigRef === rig && this.cameras['CAM-1']) return;   // 已按同一个 rig 烘过
    this._rigRef = rig;
    const M = rig ? rig.matrixWorld : null;
    const P = new THREE.Vector3(), A = new THREE.Vector3(), U = new THREE.Vector3();
    for (const [k, c] of Object.entries(CAMS)) {
      P.set(...c.pos); if (M) P.applyMatrix4(M);
      A.set(...c.aim); if (M) A.applyMatrix4(M);
      U.set(...(c.up || [0, 1, 0])); if (M) U.transformDirection(M);
      const cam = new THREE.PerspectiveCamera(c.fov, 4 / 3, c.near || 0.05, 60);
      cam.position.copy(P);
      cam.up.copy(U);
      cam.lookAt(A);
      cam.updateMatrixWorld(true);
      /* 固定机位：烘一次就不动（真实相机不会跟着件跑，件自己走进画面） */
      this.cameras[k] = cam;
    }
    this.camKey = this.camKey || 'CAM-1';
    this.cam = this.cameras[this.camKey] || this.cameras['CAM-1'];
  }

  /* ============================ DOM ============================ */
  #build() {
    const el = document.createElement('div');
    el.className = 'vp';
    el.id = 'vision-panel';
    el.innerHTML = `
      <div class="vp-hd">
        <i class="vp-dot"></i>
        <span class="vp-tt">视觉识别</span>
        <em class="vp-en">VISION</em>
        <span class="vp-camtag">CAM-1</span>
      </div>
      <div class="vp-view">
        <div class="vp-grid"></div>
        <div class="vp-corn"><i></i><i></i><i></i><i></i></div>
        <div class="vp-cross"></div>
        <div class="vp-scan"></div>
        <div class="vp-idle"><b>待机</b><em>等待扫描任务…</em></div>
        <div class="vp-badge">识别中</div>
        <div class="vp-bar"><b></b></div>
        <div class="vp-msg"></div>
        <div class="vp-noise"></div>
      </div>
      <div class="vp-ft">
        <span class="vp-obj">目标 —</span>
        <span class="vp-st">IDLE</span>
      </div>`;
    this.stage.appendChild(el);
    this.el = el;
    this.viewEl = el.querySelector('.vp-view');
    this.camTag = el.querySelector('.vp-camtag');
    this.objEl = el.querySelector('.vp-obj');
    this.stEl = el.querySelector('.vp-st');
    this.badgeEl = el.querySelector('.vp-badge');
    this.barEl = el.querySelector('.vp-bar b');
    this.msgEl = el.querySelector('.vp-msg');
    this.#syncRect();
    /* 部件信息卡原来也在右上角（.card-info 同位置），现在让它自动让到面板下方 */
    this.stage.style.setProperty('--vp-h', Math.round(this._rect ? this._rect.h + 10 : 0) + 'px');
  }

  #bindResize() {
    if (!window.ResizeObserver) return;
    this._ro = new ResizeObserver(() => { this._dirty = true; });
    this._ro.observe(this.stage);
  }

  /** 取景窗在 stage 坐标系里的位置（CSS px，左上原点） */
  #syncRect() {
    const sr = this.stage.getBoundingClientRect();
    /* 3D 视口窄的时候（窗口小 / 两侧面板都展开）把面板收窄一档，别把画面占掉太多。
     * 用 stage 宽度判断而不是 media query —— 两侧面板可以折叠，视口宽度不代表画布宽度。 */
    if (sr.width) {
      const small = sr.width < 620;
      if (this.el.classList.contains('vp-sm') !== small) {
        this.el.classList.toggle('vp-sm', small);
        this._dirty = true;
        return this.#syncRect();       // 尺寸变了，重新量一次（第二遍不会再改 class）
      }
    }
    const vr = this.viewEl.getBoundingClientRect();
    if (!vr.width) return;
    this._rect = {
      x: vr.left - sr.left, y: vr.top - sr.top,
      w: vr.width, h: vr.height,
      stageW: sr.width, stageH: sr.height,
    };
    /* 部件信息卡原来和面板抢同一个角，给它让出面板的高度 */
    this.stage.style.setProperty('--vp-h', Math.round((vr.top - sr.top) + vr.height + 12) + 'px');
    this._dirty = false;
  }

  /** 给 viewer.#updateLabels 用：这个点是不是被面板挡住了 */
  covers(x, y) {
    const r = this._rect;
    if (!r) return false;
    return x > r.x - 6 && x < r.x + r.w + 6 && y > r.y - 30 && y < r.y + r.h + 30;
  }

  /* ========================= 状态机 ========================= */
  update(dt) {
    this.#ensureCameras();          // DEVICE_RIG 建好后按世界矩阵重烘机位（第 169 轮）
    if (this._dirty) this.#syncRect();
    const fa = this.viewer.flowAction;
    if (!fa || !fa.state) { this.#toIdle(); return; }
    const st = fa.state();

    /* 演示 NG 态：压住正常状态机，停留 2 s（__vision.demoNG()） */
    if (this._ngT > 0) {
      this._ngT -= dt;
      const spot = this.spot || SPOTS[0];
      this.verdict = { ok: false, msg: '特征不匹配', conf: 0 };
      this.#paint('ng', spot.line, spot, 1);
      return;
    }

    /* 手动预览（调试 / 验收用）：window.__vision.preview('CAM-1') */
    if (this.manual) {
      if (this.camKey !== this.manual) { this.camKey = this.manual; this.cam = this.cameras[this.manual]; }
      this.#paint('live', '手动预览', null, 0);
      return;
    }

    /* 落地：当前帧是否落在某个扫描窗口里 */
    const spot = (st.active && !st.paused)
      ? SPOTS.find(s => s.stage === st.stage && s.seg === st.seg)
      : null;

    if (spot) {
      if (this.spot !== spot) {           // 刚进窗口
        this.spot = spot;
        this.camKey = spot.cam;
        this.cam = this.cameras[spot.cam];
        this.hold = 0;
        this.verdict = null;
        this.el.classList.remove('ok', 'ng');
        this.msgEl.textContent = '';
      }
      const obj = this.#objOf(spot);
      this.verdict = this.#judge(spot, obj);
      this.#paint('live', spot.line, spot, st.local);
      return;
    }

    /* 出了窗口：判定结果停留 HOLD 秒，然后回待机 */
    if (this.spot) {
      this.hold += dt;
      if (this.hold < HOLD) {
        this.#paint(this.verdict && this.verdict.ok ? 'ok' : 'ng', this.spot.line, this.spot, 1);
        return;
      }
      this.spot = null;
      this.verdict = null;
    }
    this.#toIdle();
  }

  #objOf(spot) {
    const fa = this.viewer.flowAction;
    if (!fa) return null;
    if (spot.obj === 'chip') return fa.chip || null;
    if (spot.obj === 'heat') return fa.heat || null;
    return fa.box || null;
  }

  /**
   * 识别判定 —— 全是**真条件**，不是假随机：
   *   ① 目标件在不在取景框里（投到副相机 NDC，留 8% 边距）；
   *   ② 特征件是否到位（流程十查盒盖、流程四查散热器落在带面）。
   * 正常节拍下必然成功；只有真的丢件 / 盖没扣上才会判 NG。
   */
  #judge(spot, obj) {
    if (!obj) return { ok: false, msg: '未检出目标', conf: 0, why: 'no-object' };
    const p = new THREE.Vector3().setFromMatrixPosition(obj.matrixWorld).project(this.cam);
    const inside = Math.abs(p.x) < 0.92 && Math.abs(p.y) < 0.92 && p.z > -1 && p.z < 1;
    if (!inside) return { ok: false, msg: '目标越界', conf: 0, why: 'out-of-frame' };

    if (spot.stage === 9) {                            // 流程十：盒盖必须扣上
      const fa = this.viewer.flowAction;
      const lid = fa && fa.lid, box = fa.box;
      if (!lid || !box || lid.position.y < box.position.y + 0.04) {
        return { ok: false, msg: '盒盖缺失', conf: 0, why: 'no-lid' };
      }
    }
    if (spot.stage === 3) {                            // 流程四：散热器应在带面上
      const fa = this.viewer.flowAction;
      if (!fa || !fa.heat || Math.abs(fa.heat.position.y - 2.0088) > 0.12) {
        return { ok: false, msg: '工件缺失', conf: 0, why: 'no-heat' };
      }
    }
    /* 置信度：越靠近画面中心越高（纯显示用，99.0~99.9） */
    const conf = 99.9 - Math.min(0.9, Math.hypot(p.x, p.y)) * 1.0;
    return { ok: true, msg: '识别成功', conf: Math.round(conf * 10) / 10 };
  }

  #toIdle() {
    if (this.mode === 'idle') return;
    this.mode = 'idle';
    this.el.classList.remove('live', 'ok', 'ng');
    this.el.classList.add('idle');
    this.camTag.textContent = this.camKey;
    this.objEl.textContent = '目标 —';
    this.stEl.textContent = 'IDLE';
    this.stEl.className = 'vp-st';
    this.badgeEl.textContent = '待机';
    this.barEl.style.width = '0%';
    this.msgEl.textContent = '';
    this.msgEl.className = 'vp-msg';
    this._live = false;
  }

  #paint(mode, line, spot, local) {
    const isLive = mode === 'live' || mode === 'ok' || mode === 'ng';
    this._live = isLive;
    this.mode = mode;
    this.el.classList.toggle('live', isLive);
    this.el.classList.toggle('idle', !isLive);
    this.el.classList.toggle('ok', mode === 'ok');
    this.el.classList.toggle('ng', mode === 'ng');

    this.camTag.textContent = this.camKey;
    this.objEl.textContent = '目标 ' + (spot ? spot.name : '—');
    this.badgeEl.textContent = mode === 'live'
      ? '识别中 ' + Math.min(99, Math.round(8 + 88 * local)) + '%'
      : (mode === 'ok' ? 'PASS' : mode === 'ng' ? 'NG' : 'REC');
    this.barEl.style.width = mode === 'live' ? Math.min(100, Math.round(8 + 92 * local)) + '%' : '100%';

    if (mode === 'ok' || mode === 'ng') {
      const v = this.verdict || { msg: mode === 'ok' ? '识别成功' : '识别失败', conf: 0 };
      this.msgEl.textContent = v.ok ? '✓ 识别成功' : '✕ ' + (v.msg || '识别失败');
      this.msgEl.className = 'vp-msg show ' + (v.ok ? 'ok' : 'ng');
      this.stEl.textContent = v.ok ? 'PASS' : 'NG';
      this.stEl.className = 'vp-st ' + (v.ok ? 'ok' : 'ng');
      if (v.ok) this.stEl.textContent = 'PASS ' + v.conf.toFixed(1) + '%';
    } else if (mode === 'live') {
      this.msgEl.className = 'vp-msg';
      this.stEl.textContent = 'SCAN';
      this.stEl.className = 'vp-st live';
    } else {
      this.msgEl.className = 'vp-msg';
      this.stEl.textContent = 'LIVE';
      this.stEl.className = 'vp-st live';
    }
  }

  /* ========================= 渲染 ========================= */
  /**
   * 主渲染之后调用：把取景窗那一小块矩形用副相机再画一遍。
   * autoClear 默认 true，render() 会**只清 scissor 范围内**的像素，正好把这一块换掉。
   */
  render(renderer) {
    if (!this._live) return;
    this.#ensureCameras();          // 万一第一帧就进 live（手动预览），机位也要是对的
    const r = this._rect;
    if (!r || r.w < 8 || r.h < 8) return;
    const sr = this.stage.getBoundingClientRect();
    const cr = renderer.domElement.getBoundingClientRect();
    if (!cr.width) return;
    /* DOM 坐标（左上原点） → WebGL 坐标（左下原点） */
    const x = (sr.left - cr.left) + r.x;
    const y = (cr.bottom - sr.top) - (r.y + r.h);
    const w = r.w, h = r.h;

    const cam = this.cam;
    cam.aspect = w / h;
    cam.updateProjectionMatrix();

    const prevColor = renderer.getClearColor(new THREE.Color());
    const prevAlpha = renderer.getClearAlpha();
    const prevShadow = renderer.shadowMap.autoUpdate;
    const prevViewport = renderer.getViewport(new THREE.Vector4());
    const prevExposure = renderer.toneMappingExposure;

    renderer.shadowMap.autoUpdate = false;          // 主视图这一帧已经算过阴影，不重算
    renderer.toneMappingExposure = 0.84;            // 摄像头画面压一点曝光，免得白带面一片过曝
    renderer.setClearColor(0x060c14, 1);            // 摄像头画面是不透明的（主视图是透明的）
    renderer.setScissorTest(true);
    renderer.setViewport(x, y, w, h);
    renderer.setScissor(x, y, w, h);
    renderer.render(this.viewer.scene, cam);

    renderer.setScissorTest(false);
    renderer.setViewport(prevViewport);
    renderer.setClearColor(prevColor, prevAlpha);
    renderer.toneMappingExposure = prevExposure;
    renderer.shadowMap.autoUpdate = prevShadow;
  }

  /* ========================= 对外小接口 ========================= */
  /** 手动预览某一路摄像头（不走流程）：__vision.preview('CAM-1' | 'CAM-2' | null) */
  preview(key) {
    this.manual = key || null;
    if (key) { this.camKey = key; this.cam = this.cameras[key]; }
    else this.#toIdle();
  }

  /** 演示 NG 态：__vision.demoNG() —— 不跑流程也能看到「识别失败」长什么样（停留 2 s） */
  demoNG() {
    this._ngT = 2.0;
    this.verdict = { ok: false, msg: '特征不匹配', conf: 0 };
    this.spot = this.spot || SPOTS[0];
    this.mode = 'ng';
    this.#paint('ng', this.spot.line, this.spot, 1);
  }
}
