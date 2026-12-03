/**
 * 通信配置 · OPC UA 虚拟数据源（第 185 轮）
 * ---------------------------------------------------------------------------
 * 底部「⚙ 通信配置」按钮打开。语义按 OPC UA 客户端建模：
 *   Endpoint → TCP 传输 → 安全通道(SecurityPolicy) → 会话(IdentityToken)
 *   → 订阅(PublishingInterval) → MonitoredItem 列表 → 发布通知(DataChange)
 *
 * 数据来源：**不是随机数**，全部点位都从 3D 孪生的实时状态映射：
 *   · 气缸行程  ← FlowAction.cylHead 位移反算 / 下料夹爪 lowerParts 位移
 *   · 线速      ← viewer.belt.speed（m/s → m/min）
 *   · 工位状态  ← FlowAction.state() + belt.paused（与监控看板同源）
 *   · 故障信号  ← 急停按钮 UI 状态 / 光幕使能 / 暂停超时计时 / 加热台温度
 *   · 过程数据  ← readJointAngles() / hotPanel.temp / state().cycles 等
 * 质量码按 OPC UA StatusCode 语义：Bad = 未连接或节点不可用，
 * Uncertain = 流程暂停（值保持但不可信），Good = 在线且有效。
 *
 * 不发起任何网络请求（虚拟数据源），因此 GitHub Pages 静态站也能完整演示。
 */
import { Box3, Vector3 } from 'three';

export function initComms(viewer) {
  const $ = id => document.getElementById(id);
  const drawer = $('comms-drawer');
  const btn = $('btn-comms');
  if (!drawer || !btn) return null;

  const el = {
    state: $('comms-state'), stateTxt: $('comms-state-txt'),
    endpoint: $('comms-endpoint'), security: $('comms-security'),
    auth: $('comms-auth'), userWrap: $('comms-user-wrap'), user: $('comms-user'),
    connect: $('comms-connect'), session: $('comms-session'),
    count: $('comms-count'), points: $('comms-points'),
    log: $('comms-log'), stats: $('comms-stats'), close: $('comms-close'),
    force: $('comms-force-lc'), forceTip: $('comms-force-tip'),
  };

  const TICK_MS = 250;                 // 订阅发布间隔（PublishingInterval）
  const MAX_LOG = 200;

  /* ============================================================
   * 状态
   * ============================================================ */
  const S = {
    phase: 'idle',            // idle | connecting | connected | disconnected | fault
    sessionId: '',
    samples: 0,
    intervals: [],            // 实测发布间隔（ms）
    startedAt: 0,
    pausedAcc: 0,             // 连续暂停秒数（用于「流程暂停超时」信号）
    timer: null,
    gen: 0,                   // 连接世代号：断开时 +1，作废进行中的握手
    lastPub: 0,
  };

  /* ============================================================
   * 数据采集辅助（全部真实读 3D 孪生，无随机数）
   * ============================================================ */
  const flowState = () => {
    try { return viewer.flowAction ? viewer.flowAction.state() : null; } catch (_) { return null; }
  };
  const isEstop = () => !!(window.__twinUI && window.__twinUI.estop && window.__twinUI.estop());
  /* 安全光幕（安全光栅 ×4）：状态由 viewer.setLightCurtainOccluded() 维护 ——
   * 遮挡源是本面板的「强制 IO」或后续真实网关，不在此处伪造 */
  const lcState = () => (viewer.lightCurtainState ? viewer.lightCurtainState() : { occluded: false, trips: 0, lastTripAt: 0, enabled: true });

  /* 推料气缸：flowaction.js 的 CYL.headBack0 / CYL.headT 与 HEAT.stroke（行程 135 mm）。
   * 缸头位置 z = headBack0 + stroke*ext + headT/2 → ext = (z - headBack0 - headT/2) / stroke */
  const CYL_BACK0 = -0.2185, CYL_HEADT = 0.0080, CYL_STROKE = 0.135;
  function cylPushStrokeMM() {
    const fa = viewer.flowAction;
    if (!fa || !fa.cylHead) return null;
    const ext = (fa.cylHead.position.z - CYL_BACK0 - CYL_HEADT / 2) / CYL_STROKE;
    return Math.max(0, Math.min(1, ext)) * CYL_STROKE * 1000;
  }
  /* 下料夹爪气缸：unloadarm_stl 的 setCyl(mm) 把 lowerParts.position.y 设为 −mm，
   * 缩回位 −CYL_REF_MM → y = +50；行程 = CYL_REF_MM − y（0–50 mm） */
  function gripCylStrokeMM() {
    const arm = viewer.unloadArm;
    if (!arm || !arm.lowerParts || !arm.lowerParts.length) return null;
    const ref = arm.CYL_REF_MM || 50;
    const y = arm.lowerParts[0].position.y;
    return Math.max(0, Math.min(ref, ref - y));
  }
  /* 传感器气缸组（工装32）：模型合批后节点 position 已归零，不能直接读 position —— 用世界
   * 包围盒中心，再乘 root 的逆矩阵换算回设备本地坐标，得到它在装配体里的真实安装位（mm）。 */
  const _box = new Box3(), _cen = new Vector3();
  function sensorCylMountMM() {
    const root = viewer.root;
    if (!root || !root.getObjectByName) return null;
    const o = root.getObjectByName('工作台_工装32');
    if (!o) return null;
    o.updateWorldMatrix(true, false);
    _box.setFromObject(o);
    if (_box.isEmpty()) return null;
    _box.getCenter(_cen);
    root.worldToLocal(_cen);
    return _cen.x * 1000;
  }
  function beltSpeedMMin() {
    const b = viewer.belt;
    if (!b || typeof b.speed !== 'number') return null;
    return b.speed * 60;                 // m/s → m/min
  }
  function beltRunning() {
    const b = viewer.belt;
    if (!b) return null;
    return b.paused ? 0 : 1;
  }
  function stationStates() {
    const st = flowState();
    const active = !!(st && st.active);
    const paused = !!(st && st.paused);
    const running = active && !paused;
    const beltRun = viewer.belt ? !viewer.belt.paused : false;
    const segHas = re => !!(st && st.active && re.test(st.segLabel || ''));
    return {
      arm: running ? '运行中' : paused ? '暂停' : '待机',
      belt: beltRun ? '运行中' : '停止',
      heat: segHas(/加热|保温/) ? '加热中' : '恒温待机',
      vision: segHas(/识别|扫描|相机|拍照/) ? '识别中' : '在线',
      curtain: lcState().occluded ? '遮挡报警' : '已使能',
      hmi: '在线',
      run: running,
      paused,
    };
  }
  const jointAngles = () => {
    try { return (viewer.readJointAngles && viewer.readJointAngles()) || {}; } catch (_) { return {}; }
  };

  /* ============================================================
   * 点位表（OPC UA MonitoredItem）
   *   g 分组 / n 中文名 / id NodeId / u 单位 / t 类型 / d 小数位
   *   alarm=true：值为 1 时整行标红（故障信号）
   * ============================================================ */
  const POINTS = [
    /* —— 气缸位置 —— */
    { g: '气缸位置', n: '推料气缸 · 活塞行程', id: 'Line.Cyl1.Pos', u: 'mm', t: 'real', d: 1, f: cylPushStrokeMM },
    { g: '气缸位置', n: '夹爪气缸 · 升降行程', id: 'Line.Cyl2.Pos', u: 'mm', t: 'real', d: 1, f: gripCylStrokeMM },
    { g: '气缸位置', n: '传感器气缸组 · 装配坐标 X', id: 'Line.Cyl3.MountX', u: 'mm', t: 'real', d: 1, f: sensorCylMountMM },

    /* —— 线速 —— */
    { g: '线速', n: '传送带一 · 实际线速', id: 'Line.Belt1.Speed', u: 'm/min', t: 'real', d: 2, f: beltSpeedMMin },
    { g: '线速', n: '传送带一 · 运行标志', id: 'Line.Belt1.Run', u: '0/1', t: 'bool', f: beltRunning },
    { g: '线速', n: '进给速度倍率', id: 'Line.Feed.Override', u: '×', t: 'real', d: 2, f: () => viewer.flowSpeed || 1 },

    /* —— 工位状态 —— */
    { g: '工位状态', n: '机械臂 IRB 1200', id: 'Station.Arm', u: '', t: 'str', f: () => stationStates().arm },
    { g: '工位状态', n: '传送带工位', id: 'Station.Belt', u: '', t: 'str', f: () => stationStates().belt },
    { g: '工位状态', n: '加热台工位', id: 'Station.Heat', u: '', t: 'str', f: () => stationStates().heat },
    { g: '工位状态', n: '视觉检测工位', id: 'Station.Vision', u: '', t: 'str', f: () => stationStates().vision },
    { g: '工位状态', n: '安全光幕工位', id: 'Station.Curtain', u: '', t: 'str', f: () => stationStates().curtain },
    { g: '工位状态', n: 'HMI 控制台工位', id: 'Station.HMI', u: '', t: 'str', f: () => stationStates().hmi },

    /* —— 故障信号 —— */
    { g: '故障信号', n: '急停回路', id: 'Alarm.EStop', u: '0/1', t: 'bool', alarm: true, f: () => (isEstop() ? 1 : 0) },
    { g: '故障信号', n: '安全光幕遮挡', id: 'Alarm.LightCurtain', u: '0/1', t: 'bool', alarm: true, f: () => (lcState().occluded ? 1 : 0) },
    { g: '故障信号', n: '流程暂停超时（>10 s）', id: 'Alarm.PauseOver', u: '0/1', t: 'bool', alarm: true, f: () => (S.pausedAcc >= 10 ? 1 : 0) },
    { g: '故障信号', n: '加热台超温（>210 ℃）', id: 'Alarm.HeatOverTemp', u: '0/1', t: 'bool', alarm: true,
      f: () => { const t = viewer.hotPanel ? viewer.hotPanel.temp : null; return t == null ? null : (t > 210 ? 1 : 0); } },

    /* —— 安全光栅（台面03 四角立柱上的四只安全光幕，A/B/C/D 两两对射） —— */
    { g: '安全光栅', n: '光栅 A（右前）· 光路遮挡', id: 'LC.A.Occluded', u: '0/1', t: 'bool', alarm: true, f: () => (lcState().occluded ? 1 : 0) },
    { g: '安全光栅', n: '光栅 B（右后）· 光路遮挡', id: 'LC.B.Occluded', u: '0/1', t: 'bool', alarm: true, f: () => (lcState().occluded ? 1 : 0) },
    { g: '安全光栅', n: '光栅 C（左前）· 光路遮挡', id: 'LC.C.Occluded', u: '0/1', t: 'bool', alarm: true, f: () => (lcState().occluded ? 1 : 0) },
    { g: '安全光栅', n: '光栅 D（左后）· 光路遮挡', id: 'LC.D.Occluded', u: '0/1', t: 'bool', alarm: true, f: () => (lcState().occluded ? 1 : 0) },
    { g: '安全光栅', n: '安全输出 OSSD（1=安全）', id: 'LC.OSSD', u: '0/1', t: 'bool', alarmZero: true, f: () => (lcState().occluded ? 0 : 1) },
    { g: '安全光栅', n: '光栅使能', id: 'LC.Enable', u: '0/1', t: 'bool', f: () => (lcState().enabled ? 1 : 0) },
    { g: '安全光栅', n: '累计遮挡次数', id: 'LC.TripCount', u: '次', t: 'int', f: () => lcState().trips },
    { g: '安全光栅', n: '最近遮挡时刻', id: 'LC.LastTrip', u: '', t: 'str',
      f: () => { const s = lcState(); return s.lastTripAt ? stamp(s.lastTripAt) : '—'; } },

    /* —— 过程数据 —— */
    { g: '过程数据', n: 'J1 关节角', id: 'Robot.J1', u: '°', t: 'real', d: 2, f: () => jointAngles().J1 },
    { g: '过程数据', n: 'J2 关节角', id: 'Robot.J2', u: '°', t: 'real', d: 2, f: () => jointAngles().J2 },
    { g: '过程数据', n: 'J3 关节角', id: 'Robot.J3', u: '°', t: 'real', d: 2, f: () => jointAngles().J3 },
    { g: '过程数据', n: 'J4 关节角', id: 'Robot.J4', u: '°', t: 'real', d: 2, f: () => jointAngles().J4 },
    { g: '过程数据', n: 'J5 关节角', id: 'Robot.J5', u: '°', t: 'real', d: 2, f: () => jointAngles().J5 },
    { g: '过程数据', n: 'J6 关节角', id: 'Robot.J6', u: '°', t: 'real', d: 2, f: () => jointAngles().J6 },
    { g: '过程数据', n: '加热台实际温度', id: 'Process.HeatTemp', u: '℃', t: 'real', d: 1,
      f: () => (viewer.hotPanel ? viewer.hotPanel.temp : null) },
    { g: '过程数据', n: '加热台设定温度', id: 'Process.HeatTarget', u: '℃', t: 'real', d: 1,
      f: () => (viewer.hotPanel ? viewer.hotPanel.target : null) },
    { g: '过程数据', n: '累计产量', id: 'Process.Cycles', u: '件', t: 'int', f: () => { const st = flowState(); return st ? st.cycles : null; } },
    { g: '过程数据', n: '当前工段号', id: 'Process.Stage', u: '', t: 'int',
      f: () => { const st = flowState(); return st && st.active ? st.stage + 1 : 0; } },
    { g: '过程数据', n: '段内进度', id: 'Process.SegProgress', u: '%', t: 'real', d: 1,
      f: () => { const st = flowState(); return st && st.active ? Math.min(100, (st.local || 0) * 100) : 0; } },
    { g: '过程数据', n: '本件已运行时长', id: 'Process.Elapsed', u: 's', t: 'real', d: 1,
      f: () => { const st = flowState(); return st ? st.elapsed : null; } },
  ];

  /* ============================================================
   * DOM 构建
   * ============================================================ */
  let ROWS = [];
  function buildPoints() {
    const frag = document.createDocumentFragment();
    let lastGroup = '';
    ROWS = [];
    for (const p of POINTS) {
      if (p.g !== lastGroup) {
        lastGroup = p.g;
        const g = document.createElement('div');
        g.className = 'commgroup';
        g.textContent = p.g;
        frag.appendChild(g);
      }
      const r = document.createElement('div');
      r.className = 'commrow' + (p.t === 'str' ? ' is-str' : '');
      const cn = document.createElement('span'); cn.className = 'cn';
      const b = document.createElement('b'); b.textContent = p.n;
      const i = document.createElement('i'); i.textContent = 'ns=2;s=' + p.id;
      cn.appendChild(b); cn.appendChild(i);
      const cv = document.createElement('span'); cv.className = 'cv'; cv.textContent = '—';
      const cu = document.createElement('span'); cu.className = 'cu'; cu.textContent = p.u || '';
      const cq = document.createElement('span'); cq.className = 'cq bad'; cq.textContent = 'Bad';
      const cts = document.createElement('span'); cts.className = 'cts'; cts.textContent = '—';
      r.appendChild(cn); r.appendChild(cv); r.appendChild(cu); r.appendChild(cq); r.appendChild(cts);
      frag.appendChild(r);
      ROWS.push({ p, r, cv, cq, cts });
    }
    el.points.innerHTML = '';
    el.points.appendChild(frag);
    el.count.textContent = POINTS.length + ' 点 · ' + Math.round(1000 / TICK_MS) + ' Hz';
  }

  /* ============================================================
   * 格式化 / 质量码
   * ============================================================ */
  const pad = n => String(n).padStart(2, '0');
  function stamp(ms) {
    const d = new Date(ms);
    return pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds()) + '.' + String(d.getMilliseconds()).padStart(3, '0');
  }
  function fmt(p, v) {
    if (v === null || v === undefined || Number.isNaN(v)) return '—';
    if (p.t === 'bool') return v ? '1' : '0';
    if (p.t === 'str') return String(v);
    if (p.t === 'int') return String(Math.round(v));
    return Number(v).toFixed(p.d == null ? 2 : p.d);
  }
  /** 质量码：Bad 未连接/节点不可用 · Uncertain 流程暂停 · Good 正常 */
  function qualityOf(raw) {
    if (S.phase !== 'connected') return 'bad';
    if (raw === null || raw === undefined || Number.isNaN(raw)) return 'bad';
    const st = flowState();
    if (st && st.active && st.paused) return 'uncertain';
    return 'good';
  }
  const Q_TXT = { good: 'Good', uncertain: 'Uncertain', bad: 'Bad' };

  /* ============================================================
   * 发布通知（PublishingInterval 到点执行）
   * ============================================================ */
  function publish(manual) {
    if (S.phase !== 'connected') return;
    const now = performance.now();
    if (!manual) {
      if (S.lastPub) {
        S.intervals.push(now - S.lastPub);
        if (S.intervals.length > 60) S.intervals.shift();
      }
      S.lastPub = now;
    }

    /* 暂停超时计时（真实累加，不是随机触发） */
    const st = flowState();
    if (st && st.active && st.paused) S.pausedAcc += TICK_MS / 1000;
    else S.pausedAcc = 0;

    /* 订阅发布在面板关闭时继续（只累计统计、不刷 DOM） */
    S.samples += ROWS.length;
    if (!drawer.classList.contains('is-open')) return;

    const ts = stamp(Date.now());
    let bad = 0, unc = 0;
    for (const row of ROWS) {
      let raw = null;
      try { raw = row.p.f(); } catch (_) { raw = null; }
      const q = qualityOf(raw);
      if (q === 'bad') bad++; else if (q === 'uncertain') unc++;
      row.cv.textContent = q === 'bad' ? '—' : fmt(row.p, raw);
      row.cq.textContent = Q_TXT[q];
      row.cq.className = 'cq ' + q;
      row.cts.textContent = q === 'bad' ? '—' : ts;
      /* 报警高亮：alarm=1 标红；alarmZero（如 OSSD 1=安全）在值为 0 时标红 */
      const isAlarm = row.p.alarmZero ? (q !== 'bad' && raw === 0) : (!!row.p.alarm && raw === 1);
      row.r.classList.toggle('is-alarm', isAlarm);
    }
    renderStats(bad, unc);
  }

  /* ============================================================
   * 统计 / 会话信息 / 日志
   * ============================================================ */
  function renderStats(bad = ROWS.length, unc = 0) {
    const n = S.intervals.length;
    const avg = n ? S.intervals.reduce((a, b) => a + b, 0) / n : 0;
    const jitter = n > 1 ? Math.max(...S.intervals) - Math.min(...S.intervals) : 0;
    const uptime = S.startedAt ? (Date.now() - S.startedAt) / 1000 : 0;
    el.stats.innerHTML =
      `<div class="commstat"><div class="kv">${avg ? avg.toFixed(0) + ' ms' : '—'}</div><div class="kn">实测发布周期</div></div>` +
      `<div class="commstat"><div class="kv">${jitter ? jitter.toFixed(0) + ' ms' : '—'}</div><div class="kn">周期抖动</div></div>` +
      `<div class="commstat"><div class="kv">${S.samples.toLocaleString()}</div><div class="kn">累计采集点次</div></div>` +
      `<div class="commstat"><div class="kv">${uptime ? uptime.toFixed(0) + ' s' : '—'}</div><div class="kn">会话时长</div></div>` +
      `<div class="commstat"><div class="kv">${ROWS.length - bad - unc}</div><div class="kn">Good 点位</div></div>` +
      `<div class="commstat"><div class="kv">${bad ? '<span style="color:#f87171">' + bad + '</span>' : 0}</div><div class="kn">Bad 点位</div></div>`;
  }

  function renderSession() {
    if (!S.sessionId) { el.session.innerHTML = '<span>未建立会话</span>'; return; }
    el.session.innerHTML =
      `<div>Session &nbsp;<b>${S.sessionId}</b></div>` +
      `<div>Server &nbsp;&nbsp;<b>${S.serverName}</b></div>` +
      `<div>Namespace <b>ns=2</b> · 订阅 <b>${POINTS.length}</b> 点 @ ${TICK_MS} ms</div>` +
      `<div>通道 <b class="ok">Open</b> · 订阅 <b class="ok">Publishing</b></div>`;
  }

  function addLog(msg, kind) {
    const line = document.createElement('div');
    line.className = 'ln ' + (kind || '');
    const t = document.createElement('span'); t.className = 'lt';
    t.textContent = stamp(Date.now());
    const m = document.createElement('span'); m.className = 'lm';
    m.textContent = msg;
    line.appendChild(t); line.appendChild(m);
    el.log.appendChild(line);
    while (el.log.childElementCount > MAX_LOG) el.log.removeChild(el.log.firstChild);
    el.log.scrollTop = el.log.scrollHeight;
  }

  function renderState() {
    el.state.className = 'comms-state';
    const map = {
      idle: ['未连接', ''],
      connecting: ['连接中…', 'is-connecting'],
      connected: ['已连接', 'is-connected'],
      disconnected: ['已断开', ''],
      fault: ['通信异常', 'is-fault'],
    };
    const [txt, cls] = map[S.phase] || map.idle;
    if (cls) el.state.className = 'comms-state ' + cls;
    el.stateTxt.textContent = txt;
    el.connect.textContent = S.phase === 'connected' ? '断开' : S.phase === 'connecting' ? '连接中…' : '连接';
    el.connect.classList.toggle('is-on', S.phase === 'connected');
    el.connect.disabled = S.phase === 'connecting';
  }

  const sleep = ms => new Promise(r => setTimeout(r, ms));

  /* ============================================================
   * 连接 / 断开（真实状态推进：传输 → 安全通道 → 会话 → 订阅）
   * ============================================================ */
  async function connect() {
    if (S.phase === 'connecting' || S.phase === 'connected') return;
    const gen = ++S.gen;
    S.phase = 'connecting';
    S.startedAt = Date.now();
    S.pubs = 0; S.samples = 0; S.intervals = []; S.pausedAcc = 0; S.lastPub = 0;
    el.log.innerHTML = '';
    renderState();

    const ep = (el.endpoint.value || '').trim() || 'opc.tcp://192.168.1.10:4840';
    const sec = el.security.value;
    const anon = el.auth.value === 'anon';
    addLog('Connect → ' + ep, '');
    addLog(viewer.lightCurtainInfo ? viewer.lightCurtainInfo() : '安全光栅 6 只 · 保护面：前 / 后 / 左（HMI 触摸屏朝向右面，右面不设光幕）', '');

    const steps = [
      ['TCP 传输连接建立 ' + ep.replace('opc.tcp://', ''), 260],
      ['打开安全通道 · SecurityPolicy=' + sec, 240],
      [anon ? '创建会话 · AnonymousIdentityToken' : '创建会话 · UserNameIdentityToken(' + (el.user.value || 'operator') + ')', 220],
      ['创建订阅 · PublishingInterval=' + TICK_MS + ' ms', 220],
      ['创建 ' + POINTS.length + ' 个 MonitoredItem · SamplingInterval=' + TICK_MS + ' ms', 240],
    ];
    for (const [msg, ms] of steps) {
      await sleep(ms);
      if (gen !== S.gen) return;               // 握手期间被断开
      addLog(msg, 'ok');
    }

    S.phase = 'connected';
    S.sessionId = 'urn:xinxiao:twin:session:' + Date.now().toString(36);
    S.serverName = 'SIMATIC S7-1200 OPC UA Server';
    addLog('会话就绪 · 订阅开始发布（' + POINTS.length + ' 点）', 'ok');
    renderState();
    renderSession();
    renderStats(0, 0);
    S.timer = setInterval(publish, TICK_MS);
    publish();
  }

  function disconnect(reason = 'BadSessionClosed') {
    ++S.gen;
    if (S.timer) { clearInterval(S.timer); S.timer = null; }
    if (S.phase === 'idle') return;
    const wasConnected = S.phase === 'connected';
    S.phase = 'disconnected';
    if (wasConnected) addLog('会话关闭（' + reason + '）· 订阅已删除', 'warn');
    S.sessionId = '';
    renderState();
    renderSession();
    if (drawer.classList.contains('is-open')) {
      for (const row of ROWS) {
        row.cv.textContent = '—';
        row.cq.textContent = 'Bad';
        row.cq.className = 'cq bad';
        row.cts.textContent = '—';
        row.r.classList.remove('is-alarm');
      }
      S.samples = 0; S.intervals = [];
      renderStats();
    }
  }

  /* ============================================================
   * 打开 / 关闭
   * ============================================================ */
  function setOpen(v) {
    drawer.classList.toggle('is-open', v);
    btn.classList.toggle('on', v);
    if (v) {
      /* 同步 IO 强制状态（Force 属于设备侧状态，关闭面板不会自动复位） */
      if (el.force) el.force.checked = !!(viewer.lcOccluded);
      if (el.forceTip) {
        el.forceTip.textContent = viewer.lcOccluded ? '遮挡中 · OSSD OFF' : '正常 · OSSD ON';
        el.forceTip.classList.toggle('is-on', !!viewer.lcOccluded);
      }
      if (ROWS.length) renderStats();
      if (S.phase === 'idle') connect();       // 首次打开自动建立会话
      else if (S.phase === 'connected') publish(true);
    }
  }
  const isOpen = () => drawer.classList.contains('is-open');

  btn.onclick = () => setOpen(!isOpen());
  if (el.close) el.close.onclick = () => setOpen(false);
  drawer.addEventListener('click', e => { if (e.target === drawer) setOpen(false); });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && isOpen()) setOpen(false);
  });

  /* 连接按钮：已连接则断开 */
  el.connect.onclick = () => {
    if (S.phase === 'connected' || S.phase === 'connecting') disconnect('BadSessionClosed');
    else connect();
  };

  /* 第 186 轮：IO 强制（Force IO）—— 工业调试里真实存在的操作，用来验证安全回路。
   * 强制遮挡：光幕遮挡=1 → OSSD=0，4 只光幕报警灯亮；若流程在跑，安全联锁先让流程停止。
   * 复位后一切恢复。信号本身不伪造，由操作员强制写入。 */
  function applyForce(on, quiet) {
    const v = viewer.setLightCurtainOccluded ? viewer.setLightCurtainOccluded(on) : false;
    if (!quiet) {
      addLog(v ? 'IO 强制 ON · 安全光幕遮挡=1（测试位）→ OSSD=OFF' : 'IO 强制 OFF · 安全光幕恢复（OSSD=ON）', v ? 'warn' : 'ok');
    }
    if (v) {
      const fa = viewer.flowAction;
      const st = flowState();
      if (fa && st && st.active && !st.paused) {
        fa.stop();
        addLog('安全输出 OSSD 断开 → 流程安全停止（安全联锁优先于 HMI）', 'warn');
      }
    }
    if (el.force) el.force.checked = v;
    if (el.forceTip) el.forceTip.textContent = v ? '遮挡中 · OSSD OFF' : '正常 · OSSD ON';
    if (el.forceTip) el.forceTip.classList.toggle('is-on', v);
    if (S.phase === 'connected') publish(true);   // 强制/复位后立即刷新，不污染发布周期统计
    return v;
  }
  if (el.force) el.force.onchange = () => applyForce(el.force.checked);
  el.auth.onchange = () => {
    el.userWrap.hidden = el.auth.value !== 'user';
  };
  /* 端点 / 安全策略变更：已连接时先断开（等价于 OPC UA 客户端重新配置） */
  const onChangeCfg = () => {
    if (S.phase === 'connected') {
      addLog('连接参数已修改，会话将按新配置重建', 'warn');
      disconnect('BadSecurityChecksFailed');
    }
  };
  el.endpoint.onchange = onChangeCfg;
  el.security.onchange = onChangeCfg;

  /* ============================================================
   * 初始化
   * ============================================================ */
  buildPoints();
  el.userWrap.hidden = true;
  if (el.force) el.force.checked = !!(viewer.lcOccluded);
  if (el.forceTip) el.forceTip.textContent = viewer.lcOccluded ? '遮挡中 · OSSD OFF' : '正常 · OSSD ON';
  renderState();
  renderSession();
  renderStats();
  addLog('客户端就绪 · 等待连接（虚拟数据源：数据取自本机 3D 孪生状态）', '');
  addLog('安全光栅 ' + (viewer.lightCurtainInfo ? viewer.lightCurtainInfo() : '8 只 · 后/左/右三面保护（HMI 操作面不设光幕）'), '');

  return {
    isOpen,
    toggle: () => setOpen(!isOpen()),
    connect,
    disconnect,
    phase: () => S.phase,
    points: POINTS.length,
  };
}
