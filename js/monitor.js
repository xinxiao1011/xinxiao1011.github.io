/**
 * 监控看板（第 179 轮）
 * ---------------------------------------------------------------------------
 * 底部「监控看板」按钮打开，三栏：
 *   · 工位状态 —— 机械臂 / 传送带 / 加热台 / 视觉相机 / 安全光幕 / HMI 控制台
 *   · 生产节拍 —— 流程阶段、段进度、单件节拍、累计产量
 *   · 故障台帐 —— 预置历史示例 + 运行时事件（暂停超时 / 急停按钮）
 *
 * 数据源：viewer.flowAction.state() 的实时快照 + viewer.belt 的皮带状态，
 * 不靠墙钟推断，与 3D 动作严格同源。
 */
export function initMonitor(viewer) {
  const $ = id => document.getElementById(id);
  const drawer = $('mon-drawer');
  const btn = $('btn-monitor');
  const closeBtn = $('mon-close');
  const stBox = $('mon-stations');
  const beatBox = $('mon-beat');
  const faultBox = $('mon-faults');
  if (!drawer || !btn || !stBox) return null;

  /* ---------------- 故障台帐 ---------------- */
  /* 预置三条历史（演示数据，标注在标题上）；运行时由暂停超时 / 急停追加。 */
  const faults = [
    { t: '08:42', w: '加热台', d: '温度超限 218℃ > 210℃', done: true },
    { t: '09:15', w: '视觉相机', d: '盒盖识别超时 2.5 s', done: true },
    { t: '09:40', w: '安全光幕', d: '遮挡报警（人员接近）', done: true },
  ];

  function addFault(w, d, done = false) {
    const n = new Date();
    const t = [n.getHours(), n.getMinutes(), n.getSeconds()]
      .map(v => String(v).padStart(2, '0')).join(':');
    const item = { t, w, d, done, ts: Date.now() };
    faults.unshift(item);
    if (faults.length > 40) faults.pop();
    renderFaults();
    return item;
  }

  function resolveFault(item) {
    if (!item) return;
    item.done = true;
    renderFaults();
  }

  /* ---------------- 工位状态 ---------------- */
  const segHas = (st, re) => !!(st && st.active && re.test(st.segLabel || ''));

  function stationRows(st) {
    const active = !!(st && st.active);
    const paused = !!(st && st.paused);
    const running = active && !paused;
    const beltRun = viewer.belt ? !viewer.belt.paused : false;
    const heat = segHas(st, /加热|保温/);
    const vision = segHas(st, /识别|扫描|相机|拍照/);
    return [
      { n: '机械臂 IRB 1200', s: running ? '运行中' : paused ? '暂停' : '待机', c: running ? 'run' : paused ? 'warn' : '' },
      { n: '传送带', s: beltRun ? '运行中' : '停止', c: beltRun ? 'run' : '' },
      { n: '加热台', s: heat ? '加热中' : '恒温待机', c: heat ? 'run' : '' },
      { n: '视觉相机', s: vision ? '识别中' : '在线', c: vision ? 'run' : '' },
      { n: '安全光幕', s: '已使能', c: 'run' },
      { n: 'HMI 控制台', s: '在线', c: 'run' },
    ];
  }

  function renderStations(st) {
    stBox.innerHTML = stationRows(st).map(r =>
      `<div class="mon-st ${r.c}"><i class="dot"></i><span class="nm">${r.n}</span><span class="st">${r.s}</span></div>`
    ).join('');
  }

  /* ---------------- 生产节拍 ---------------- */
  function renderBeat(st) {
    const active = !!(st && st.active);
    const paused = !!(st && st.paused);
    const dur = (st && st.duration) || 600;
    const elapsed = (st && st.elapsed) || 0;
    const pct = active ? Math.max(0, Math.min(100, elapsed / dur * 100)) : 0;
    const segPct = active ? Math.round((st.local || 0) * 100) : 0;
    const stageNo = active ? st.stage + 1 : 0;
    const stageCount = (st && st.stageCount) || 10;
    const stateTxt = active ? (paused ? '已暂停' : '运行中') : '待机';
    beatBox.innerHTML = `
      <div class="mon-kpis">
        <div class="mon-kpi"><div class="kv">${(st && st.cycles) || 0}</div><div class="kn">累计产量（件）</div></div>
        <div class="mon-kpi"><div class="kv ${active ? 'g' : ''}">${stateTxt}</div><div class="kn">流程状态</div></div>
        <div class="mon-kpi"><div class="kv">${dur.toFixed(0)} s</div><div class="kn">单件节拍（1×）</div></div>
        <div class="mon-kpi"><div class="kv">${active ? elapsed.toFixed(1) : '0.0'} s</div><div class="kn">本件已运行</div></div>
      </div>
      <div class="mon-beatline"><span>流程</span><b>${active ? (st.stageName || '—') : '待启动'}</b>
        <span style="margin-left:auto">第 <b>${stageNo}</b>/<b>${stageCount}</b> 阶段</span></div>
      <div class="mon-bar"><i style="width:${pct.toFixed(1)}%"></i></div>
      <div class="mon-beatline"><span>本段</span><b>${segPct}%</b>
        <span style="margin-left:auto">${active ? (st.segLabel || '—') : '—'}</span></div>
      <div class="mon-beatline"><span>段号</span><b>${active ? (st.seg + 1) : '-'}/${(st && st.total) || 0}</b>
        <span style="margin-left:auto">速度 <b>${(viewer.flowSpeed || 1).toFixed(2)}×</b></span></div>`;
  }

  /* ---------------- 故障台帐渲染 ---------------- */
  function renderFaults() {
    if (!faultBox) return;
    faultBox.innerHTML = faults.length ? faults.map(f =>
      `<div class="mon-fault"><span class="t">${f.t}</span><span class="fw">${f.w}</span>` +
      `<span class="ft">${f.d}</span><span class="fs ${f.done ? 'done' : 'open'}">${f.done ? '已处理' : '未处理'}</span></div>`
    ).join('') : '<div class="doc-empty">暂无故障记录</div>';
  }

  /* ---------------- 总刷新 ---------------- */
  function render() {
    if (!drawer.classList.contains('is-open')) return;
    let st = null;
    try { st = viewer.flowAction ? viewer.flowAction.state() : null; } catch (_) { }
    renderStations(st);
    renderBeat(st);
    renderFaults();
  }

  /* ---------------- 运行时：暂停超时进台帐 ---------------- */
  let pauseAcc = 0, pauseItem = null;
  setInterval(() => {
    let st = null;
    try { st = viewer.flowAction ? viewer.flowAction.state() : null; } catch (_) { }
    if (!st) return;
    if (st.active && st.paused) {
      pauseAcc += 1;
      if (pauseAcc >= 10 && !pauseItem) pauseItem = addFault('HMI 流程', '流程暂停超时（> 10 s）', false);
    } else {
      if (pauseItem) { pauseItem.done = true; pauseItem = null; renderFaults(); }
      pauseAcc = 0;
    }
  }, 1000);

  /* ---------------- 打开 / 关闭 ---------------- */
  function setOpen(v) {
    drawer.classList.toggle('is-open', v);
    btn.classList.toggle('on', v);
    if (v) render();
  }
  function toggle() { setOpen(!drawer.classList.contains('is-open')); }

  btn.onclick = toggle;
  if (closeBtn) closeBtn.onclick = () => setOpen(false);
  drawer.addEventListener('click', e => { if (e.target === drawer) setOpen(false); });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && drawer.classList.contains('is-open')) setOpen(false);
  });

  setInterval(render, 800);   // 打开期间每 0.8 s 刷新（关闭时 render 直接返回）

  return { addFault, resolveFault, isOpen: () => drawer.classList.contains('is-open'), toggle };
}
