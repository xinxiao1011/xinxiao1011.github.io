/**
 * 实时订单 · 工艺流程看板（第 38 轮建立，第 40 轮改为跟随统一流程）
 * ---------------------------------------------------------------------------
 * 这不是一块静态假表格：订单按这台「芯片实验工作台」的**真实工艺流程**实时流转。
 *
 * 【第 40 轮改造】生产节拍不再由墙钟推算，而是直接读 `FlowAction.state()`：
 *   · 点机台 HMI 屏（面板已删，交互留在机台本体）→ 15 段脚本动作运行，看板与动作**同一相位**；
 *   · 每跑完一次完整流程（cycleCount +1）= 产出 1 件，订单进度 +1；
 *   · 机械臂待机时不产件，看板显示「待机 · 等待 HMI 启动指令」，不做假计数；
 *   · 仍保留 `btn-play` 的 GLB 循环动画「预览」模式：只看工序条，不计产。
 *
 * 数据链路（可替换为真实 MES）：
 *   · FlowAction.state() -> 工序相位 / 段号 / 完工件数
 *   · 订单级事件写入既有「事件 / 报警日志」，数据源可整段换成 WebSocket 推送
 */

/** 7 道工序。end = 该工序在 0~1 相位上的结束边界；tags 对应 viewer.js 的工位标签（旧：GLB 循环动画） */
export const FLOW_STEPS = [
  { key: 'S1', short: '上料', name: '上料备料 · 井升推料', stations: ['井升推料台', '传送带'],
    tags: ['PUSH', 'BELT'], end: 0.121, frame: '1–30' },
  { key: 'S2', short: '送料', name: '皮带送料 · 视觉定位', stations: ['传送带', '视觉相机', '检测立杆'],
    tags: ['BELT', 'BELT2'], end: 0.196, frame: '30–48' },
  { key: 'S3', short: '抓取', name: '夹爪抓取 · 工件夹持', stations: ['二指夹爪', '紧式夹爪'],
    tags: ['CLAMP'], end: 0.246, frame: '48–60' },
  { key: 'S4', short: '提升', name: '夹紧提升 · 大臂俯仰', stations: ['大臂 J2', '小臂 J3'],
    tags: ['J2', 'J3'], end: 0.396, frame: '60–96' },
  { key: 'S5', short: '搬运', name: '搬运转身 · J1/J4 回转', stations: ['回转座 J1', '腕部 J4'],
    tags: ['J1'], end: 0.546, frame: '96–132' },
  { key: 'S6', short: '放置', name: '对位入槽 · 加热处理', stations: ['末端放置台', '盒子台', '加热台'],
    tags: ['PLACE', 'CASSETTE', 'HEAT'], end: 0.729, frame: '132–176' },
  { key: 'S7', short: '下料', name: '松爪回位 · 检测入库', stations: ['下料机械手', '成品桥', '滑桥'],
    tags: ['UNLOAD', 'BR-1', 'BR-2', 'BR-3', 'SLIDE-1', 'SLIDE-2'], end: 1.000, frame: '176–240' },
];

/**
 * 统一流程折成 7 道工序（仅用于「待机 / GLB 预览」时的工序条，语义是流程一的 15 段分解）。
 * seg = [from, to] 为该工序覆盖的段下标（0 基，含两端），与 SEGS 一一对应。
 */
export const ACTION_STEPS = [
  { key: 'A1', short: '对位', name: '末端放置台 · 夹爪工位对位', from: 0, to: 2,
    stations: ['末端放置台', '二指夹爪'], tags: ['PLACE', 'J6'] },
  { key: 'A2', short: '取盒', name: '盒子台 · 夹取最右盒', from: 3, to: 5,
    stations: ['盒子台', '大臂 J2', '小臂 J3'], tags: ['CASSETTE', 'J2', 'J3'] },
  { key: 'A3', short: '送带', name: '搬运至传送带 · 摄像头正下方', from: 6, to: 8,
    stations: ['传送带', '回转座 J1'], tags: ['BELT', 'J1'] },
  { key: 'A4', short: '识别', name: '视觉识别 · 相机扫码', from: 9, to: 9,
    stations: ['摄像头', '传送带'], tags: ['CAMERA', 'BELT'] },
  { key: 'A5', short: '转运', name: '二次夹取 · 搬运至固定台', from: 10, to: 12,
    stations: ['传送带', '固定台', '腕部 J4·J5'], tags: ['BELT', 'FIXTURE', 'J4·J5'] },
  { key: 'A6', short: '入腔', name: '放入固定台内腔', from: 13, to: 13,
    stations: ['固定台', '二指夹爪'], tags: ['FIXTURE'] },
  { key: 'A7', short: '回位', name: '松爪回位 · 待机', from: 14, to: 14,
    stations: ['回转座 J1', '末端放置台'], tags: ['J1', 'PLACE'] },
];

/**
 * 【第 79 轮新增】八段连贯流程的节点表。
 * ---------------------------------------------------------------------------
 * 用户要求「点一次启动，前一段跑完下一段直接接上、整条动画到第八段跑完才结束」，
 * 所以**跑流程时工序条必须显示这 8 个流程节点**，而不能沿用上面那张「流程一的 15 段分解」：
 * 段号在每个流程内部都从 0 重新计，用 ACTION_STEPS 的 from/to 去匹配 act.seg，
 * 流程八跑到 seg 9 会被错判成「A4 视觉识别」（实际是"搬运至传送带上方"）。
 *
 * 约定：index === act.stage，直接一一对应，不再做区间匹配。
 */
export const STAGE_STEPS = [
  { key: 'P1', short: '取盒', name: '夹爪取盒 → 传送带识别 → 放上固定台',
    stations: ['盒子台', '传送带', '固定台'], tags: ['CASSETTE', 'BELT', 'FIXTURE'] },
  { key: 'P2', short: '取盖', name: '吸盘取盒盖 · 芯片 → 盖子台',
    stations: ['固定台', '盖子台', '芯片台'], tags: ['FIXTURE', 'LID', 'STAGE'] },
  { key: 'P3', short: '点胶', name: '点胶阀沿方框涂一圈胶',
    stations: ['末端放置台', '盖子台'], tags: ['PLACE', 'LID'] },
  { key: 'P4', short: '散热器', name: '推料 → 识别 → 校准 → 贴装散热器',
    stations: ['井升推料台', '传送带', '校准斜台', '盖子台'], tags: ['PUSH', 'BELT', 'CALIB', 'LID'] },
  { key: 'P5', short: '压紧', name: '吸盘下压 · 散热器与芯片压紧',
    stations: ['盖子台'], tags: ['LID'] },
  { key: 'P6', short: '加热', name: '加热台 25s → 台面01 10s → 入盒',
    stations: ['盖子台', '加热台', '盒子'], tags: ['LID', 'HEAT', 'CASSETTE'] },
  { key: 'P7', short: '扣盖', name: '吸盘把盒盖扣回盒口',
    stations: ['盖子台', '固定台'], tags: ['LID', 'FIXTURE'] },
  { key: 'P8', short: '下料', name: '夹已盖盖的盒子 → 搬上传送带 → 夹爪归位',
    stations: ['固定台', '传送带', '末端放置台'], tags: ['FIXTURE', 'BELT', 'PLACE'] },
  { key: 'P9', short: '入线', name: '传送带送盒 → 撞碰撞块 → 下料机械手夹取 → 放上第二传送带',
    stations: ['传送带', '碰撞块', '下料机械手', '传送带二'], tags: ['BELT', 'BUMPER', 'UNLOAD', 'BELT2'] },
  { key: 'P10', short: '入库', name: '传送带二送盒 → 摄像头2 识别 → 气缸1 推入成品桥1 → 顺斜槽滑到最末端',
    stations: ['传送带二', '摄像头2', '气缸1', '成品桥1'], tags: ['BELT2', 'CAMERA-2', 'CYL-1', 'BR-1'] },
];

/** 产品目录（芯片实验 / 小批量试制），订单按此循环生成 */
const CATALOG = [
  { model: 'CX-820 晶圆级芯片', lot: 'LOT-2611-A', customer: '微纳实验室 A 组', qty: 8,  pri: '加急' },
  { model: 'MEMS-24 压力传感器', lot: 'LOT-2611-B', customer: '封装验证线',     qty: 10, pri: '普通' },
  { model: 'SiP-16 系统级封装',  lot: 'LOT-2611-C', customer: '可靠性中心',      qty: 6,  pri: '加急' },
  { model: 'GaN-05 功率器件',    lot: 'LOT-2611-D', customer: '功率电子组',      qty: 12, pri: '普通' },
  { model: 'CIS-12 图像传感器',  lot: 'LOT-2611-E', customer: '视觉检测组',      qty: 9,  pri: '普通' },
];

const pad = (n, w = 4) => String(n).padStart(w, '0');
const hhmm = d => d.toTimeString().slice(0, 5);

export class OrderFlow {
  /**
   * @param {object} viewer     TwinViewer（读 readFlow / 高亮工位标签）
   * @param {object} telemetry  Telemetry（复用日志）
   * @param {object} refs       DOM 引用 { card, pill, pillTxt }
   */
  constructor(viewer, telemetry, refs) {
    this.viewer = viewer;
    this.telemetry = telemetry;
    this.refs = refs;

    this.seq = 147;                    // 工单号起始
    this.queue = [];                   // 待生产订单（含当前单，queue[0] 即在制）
    this.today = new Date();
    this.doneOrders = 0;
    this.totalUnits = 0;
    this.okUnits = 0;

    this.t = 0;                        // 生产节拍累计秒（跨循环连续）
    this.lastCycle = 0;
    this.phase = 0;
    this.stepIdx = -1;
    this.mode = 'idle';                // action = 统一流程在跑 / preview = 只看 GLB 动画 / idle = 待机
    this.stepList = STAGE_STEPS;       // 当前工序表（换模式时切换）
    this._lastActiveStage = -1;        // 上一拍跑到的流程节点（待机时保留显示）
    this.segLabel = '';                // 当前流程内的动作段标签（FlowAction.state().segLabel）
    this.lastCycles = 0;               // FlowAction.cycleCount 的上一拍读数
    this.playing = false;
    this.playOffset = 0;               // 播放/暂停切换时保持 t 连续
    this.speed = 1;
    this.timeScale = 1;                // 演示快进（仅墙钟模式生效；播放动画时严格跟随动画时钟）
    this._lastTs = performance.now();
    this.timer = null;

    for (let i = 0; i < 4; i++) this.queue.push(this.#newOrder());
    this.#mount();
    this.#render(true);
  }

  /* ---------------- 订单生成 ---------------- */
  #newOrder() {
    const c = CATALOG[this.seq % CATALOG.length];
    const id = 'WO-' + this.today.toISOString().slice(0, 10).replace(/-/g, '') + '-' + pad(this.seq);
    const eta = new Date(Date.now() + (this.queue.length + 1) * 22 * 60000);
    this.seq++;
    return {
      id,
      model: c.model, lot: c.lot, customer: c.customer,
      qty: c.qty, pri: c.pri,
      done: 0, bad: 0,
      eta: hhmm(eta),
      started: hhmm(new Date()),
    };
  }

  get current() { return this.queue[0]; }

  /* ---------------- DOM 骨架（只建一次，之后只改数值 / class） ---------------- */
  #mount() {
    const card = this.refs.card;
    card.innerHTML = `
      <h3>实时订单 · 工艺流程 <span class="ord-live" id="ord-live">实时</span></h3>

      <div class="ord-head">
        <div class="ord-no" id="ord-no">—</div>
        <div class="ord-pri" id="ord-pri">普通</div>
      </div>
      <div class="ord-model" id="ord-model">—</div>
      <div class="ord-meta">
        <div><span>批次</span><b id="ord-lot">—</b></div>
        <div><span>客户</span><b id="ord-customer">—</b></div>
        <div><span>交期</span><b id="ord-eta">—</b></div>
      </div>

      <div class="ord-prog">
        <div class="ord-prog-top"><span>生产进度</span><b id="ord-count">0 / 0 件</b></div>
        <div class="ord-bar"><i id="ord-bar"></i></div>
        <div class="ord-prog-sub"><span id="ord-pct">0%</span><span id="ord-src">节拍源 · 实时数据流</span></div>
      </div>

      <div class="ord-flow" id="ord-flow">${this.#stripHTML()}</div>

      <div class="ord-now">
        <div class="ord-now-k">当前工序</div>
        <div class="ord-now-name" id="ord-step">—</div>
        <div class="ord-stations" id="ord-stations">—</div>
      </div>

      <div class="ord-takt">节拍 <b id="ord-takt">0.0 / 10.0 s</b> · 单件标准 10.0 s</div>

      <div class="ord-kpis">
        <div><b id="ord-done-orders">0</b><span>完工订单</span></div>
        <div><b id="ord-units">0</b><span>累计产出</span></div>
        <div><b id="ord-yield">100%</b><span>综合良率</span></div>
      </div>

      <div class="ord-queue">
        <div class="ord-queue-h">待生产队列 <span id="ord-queue-n">0</span></div>
        <div class="ord-queue-list" id="ord-queue-list"></div>
      </div>`;

    this.el = {};
    for (const id of ['ord-live', 'ord-no', 'ord-pri', 'ord-model', 'ord-lot', 'ord-customer',
      'ord-eta', 'ord-count', 'ord-bar', 'ord-pct', 'ord-src', 'ord-flow', 'ord-step',
      'ord-stations', 'ord-takt', 'ord-done-orders', 'ord-units', 'ord-yield',
      'ord-queue-n', 'ord-queue-list']) this.el[id] = card.querySelector('#' + id);
    this.steps = [...card.querySelectorAll('.ord-step')];
  }

  #stripHTML() {
    return this.stepList.map((s, i) => `
      <div class="ord-step" data-i="${i}" title="${s.name}">
        <span class="ord-dot">${i + 1}</span>
        <span class="ord-sname">${s.short}</span>
      </div>`).join('');
  }

  /** 切换工序表（统一流程 ↔ GLB 预览），只在模式变化时重建一次 DOM */
  #setSteps(list) {
    if (this.stepList === list) return;
    this.stepList = list;
    this.el['ord-flow'].innerHTML = this.#stripHTML();
    this.steps = [...this.refs.card.querySelectorAll('.ord-step')];
    this._lastStep = -2;      // 强制重刷高亮
  }

  /* ---------------- 节拍 ---------------- */
  start() {
    this._lastTs = performance.now();
    // 100 ms 刷新足够顺滑，又不与 three.js 主循环抢帧
    this.timer = setInterval(() => this.#tick(), 100);
  }
  stop() { clearInterval(this.timer); }

  #tick() {
    const now = performance.now();
    const dt = Math.min((now - this._lastTs) / 1000, 0.5);
    this._lastTs = now;

    const f = this.viewer.readFlow ? this.viewer.readFlow()
      : { playing: false, speed: 1, duration: 10, clock: 0, action: null };
    const dur = f.duration || 10;
    const act = f.action || null;
    this.speed = f.speed || 1;

    // ---- 完工计数：只认统一流程跑完的次数（一件 = 一次 15 段流程），不再靠墙钟推算 ----
    if (act && act.cycles !== this.lastCycles) {
      const n = Math.min(Math.max(act.cycles - this.lastCycles, 0), 99);
      this.lastCycles = act.cycles;
      if (n > 0) this.#onUnit(n);
    }

    let mode;
    if (act && act.active) {
      /* ① 统一流程在跑：工序 / 相位 / 节拍全部取 FlowAction 的内部状态
         【第 79 轮】工序条改挂 STAGE_STEPS（8 个流程节点），index 直接等于 act.stage：
         段号在每个流程内部都从 0 重新计，用 from/to 区间匹配会跨流程错判。 */
      mode = 'action';
      this.#setSteps(STAGE_STEPS);
      const nStage = Math.max(STAGE_STEPS.length, act.stageCount || 0);
      this.stepIdx = Math.min(Math.max(act.stage | 0, 0), nStage - 1);
      this._lastActiveStage = this.stepIdx;   // 跑完掉回待机时保留，8 个节点留"已完成"
      this.segLabel = act.segLabel || '';
      this.phase = Math.min((act.seg + act.local) / act.total, 0.999);
      this.taktNow = act.elapsed;
      this.taktDur = act.duration;
    } else if (f.playing) {
      /* ② 只点了「播放」看 GLB 循环动画：工序条跟着动画相位，不产件 */
      mode = 'preview';
      this.#setSteps(FLOW_STEPS);
      if (!this._wasPlaying) {
        // 进入播放：偏移取周期整数倍，保证取模后的相位严格等于动画相位
        this.playOffset = Math.round((this.t - f.clock) / dur) * dur;
      }
      this.t = this.playOffset + f.clock;
      this.phase = (this.t % dur) / dur;
      let i = FLOW_STEPS.findIndex(s => this.phase < s.end);
      if (i < 0) i = FLOW_STEPS.length - 1;
      this.stepIdx = i;
      this.taktNow = this.phase * dur;
      this.taktDur = dur;
    } else {
      /* ③ 待机：机械臂不动就不产件，看板如实显示等待指令
         【第 79 轮】待机也留在 STAGE_STEPS，跑过一轮后 8 个节点保持"已完成"，
         与动作态同一套节点，避免 7↔8 来回切换导致视图跳动。 */
      mode = 'idle';
      this.#setSteps(STAGE_STEPS);
      if (this._wasPlaying) this.t = Math.round(this.t / dur) * dur;
      // 复位（elapsed 归零）后清掉"上一轮已完成"的标记
      if (!act || act.elapsed === 0) this._lastActiveStage = -1;
      this.stepIdx = this._lastActiveStage;
      this.segLabel = '';
      this.phase = 0;
      this.taktNow = 0;
      this.taktDur = act ? act.duration : 17.4;
    }
    this._wasPlaying = !!f.playing;
    this.playing = !!(act && act.active);

    this.mode = mode;
    const changed = (mode !== this._lastMode) || (this.stepIdx !== this._lastStep);
    this._lastMode = mode;
    this._lastStep = this.stepIdx;
    if (changed) this.#highlightStations();

    this.#render(false);
  }

  /** 完成 n 件：累加进度、偶尔判不良、满单则完工并自动转入下一单 */
  #onUnit(n = 1) {
    const fast = this.timeScale > 1;
    for (let k = 0; k < n; k++) {
      const o = this.current;
      if (!o) break;
      o.done++;
      this.totalUnits++;
      // 试制线偶发不良（约 1.5%），让良率不是永远 100% 的假数
      const bad = Math.random() < 0.015;
      if (bad) o.bad++; else this.okUnits++;
      // 快进时只在完工处记日志，避免几十条逐件记录刷屏
      if (!fast) {
        this.telemetry && this.telemetry.log('info',
          `${o.id} 完成第 ${o.done}/${o.qty} 件${bad ? '（检出不良，已隔离）' : '，检测合格'}`);
      }
      if (o.done >= o.qty) this.#finishOrder();
    }
  }

  #finishOrder() {
    const o = this.queue.shift();
    this.doneOrders++;
    const yieldPct = (this.totalUnits ? this.okUnits / this.totalUnits * 100 : 100).toFixed(1);
    this.telemetry && this.telemetry.log('info',
      `订单 ${o.id} 完工：${o.qty} 件全部下线，批次 ${o.lot} 良率 ${yieldPct}%，转入下一工单`);
    if (this.queue.length < 3) this.queue.push(this.#newOrder());
    if (!this.queue.length) this.queue.push(this.#newOrder());
    this.telemetry && this.telemetry.log('info', `新工单 ${this.current.id} 已下达，${this.current.model} × ${this.current.qty} 件，开始排产`);
  }

  /** 当前工序对应的 3D 工位标签高亮（待机时全部取消高亮） */
  #highlightStations() {
    const s = this.stepIdx >= 0 ? this.stepList[this.stepIdx] : null;
    if (this.viewer.setFlowStations) this.viewer.setFlowStations(s ? s.tags : []);
  }

  /* ---------------- 渲染 ---------------- */
  #render(first) {
    const o = this.current;
    if (!o) return;
    const E = this.el;
    const dur = this.taktDur || 10;

    E['ord-no'].textContent = o.id;
    E['ord-pri'].textContent = o.pri;
    E['ord-pri'].className = 'ord-pri' + (o.pri === '加急' ? ' hot' : '');
    E['ord-model'].textContent = o.model;
    E['ord-lot'].textContent = o.lot;
    E['ord-customer'].textContent = o.customer;
    E['ord-eta'].textContent = o.eta;

    const pct = o.qty ? o.done / o.qty * 100 : 0;
    E['ord-count'].textContent = `${o.done} / ${o.qty} 件`;
    E['ord-bar'].style.width = pct.toFixed(1) + '%';
    E['ord-pct'].textContent = pct.toFixed(1) + '%';

    const act = this.mode === 'action';
    E['ord-src'].textContent = act ? '节拍源 · 统一流程实时相位'
      : (this.mode === 'preview' ? '节拍源 · 动画预览（不计产）' : '节拍源 · 待机，等待 HMI 指令');
    E['ord-live'].textContent = act ? '运行中' : (this.mode === 'preview' ? '预览' : '待机');
    E['ord-live'].className = 'ord-live' + (act ? ' sync' : '');

    const s = this.stepIdx >= 0 ? this.stepList[this.stepIdx] : null;
    E['ord-step'].textContent = s
      ? `${this.stepIdx + 1} / ${this.stepList.length}  ${s.name}`
      : '待机 · 点击机台 HMI 屏下发流程';
    // 运行中额外显示「本流程内的动作段」，让八段连贯流程里的每一小步都看得见
    E['ord-stations'].textContent = s
      ? '工位：' + s.stations.join(' · ') +
        (this.mode === 'action' && this.segLabel ? '　｜　动作：' + this.segLabel : '')
      : '工位：—';
    E['ord-takt'].textContent = `${(this.taktNow || 0).toFixed(1)} / ${dur.toFixed(1)} s`;

    // 运行中：当前节点琥珀色脉动、前面打勾；待机：上一轮跑过的节点留绿色「已完成」，不再脉动
    const live = this.mode === 'action';
    this.steps.forEach((el, i) => {
      const done = this.stepIdx >= 0 && (live ? i < this.stepIdx : i <= this.stepIdx);
      el.classList.toggle('is-done', done);
      el.classList.toggle('is-now', live && i === this.stepIdx);
    });

    E['ord-done-orders'].textContent = this.doneOrders;
    E['ord-units'].textContent = this.totalUnits;
    E['ord-yield'].textContent = (this.totalUnits ? this.okUnits / this.totalUnits * 100 : 100).toFixed(1) + '%';

    const q = this.queue.slice(1);
    E['ord-queue-n'].textContent = q.length;
    E['ord-queue-list'].innerHTML = q.map((x, i) => `
      <div class="ord-queue-row">
        <span class="ord-qi">${pad(i + 1, 2)}</span>
        <span class="ord-qid">${x.id}</span>
        <span class="ord-qm">${x.model}</span>
        <span class="ord-qq">${x.qty} 件</span>
        ${x.pri === '加急' ? '<span class="ord-qhot">急</span>' : ''}
      </div>`).join('');

    // 顶栏徽标
    if (this.refs.pillTxt) {
      this.refs.pillTxt.textContent = `${o.id} · ${o.done}/${o.qty} 件`;
    }
    if (this.refs.pill) {
      this.refs.pill.classList.toggle('is-sync', act);
    }

    if (first) this.#highlightStations();
  }
}
