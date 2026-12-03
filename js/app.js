import { TwinViewer } from './viewer.js';
import { Telemetry, JOINTS } from './telemetry.js';
import { OrderFlow } from './orders.js';
import { initDocs } from './docs.js';
import { initMonitor } from './monitor.js';
import { initComms } from './opcuaconfig.js';
import { initRails } from './rails.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const $ = id => document.getElementById(id);

// 高模（66 万面）与低模（19.8 万面，LOD 减面）二选一，按显卡能力自动决定
/* 第 183 轮：线上资源统一走 jsDelivr（fastly 节点）；本地 serve.js 会把该前缀改回 './' */
const CDN = 'https://fastly.jsdelivr.net/gh/xinxiao1011/xinxiao1011.github.io@main/';
const MODEL_HIGH = CDN + 'models/bench_anim_draco.glb';
const MODEL_LOW  = CDN + 'models/bench_lite_draco.glb';
let MODEL_URL = MODEL_HIGH;

// 下料机械手（第 84 轮）：用户在「芯片」文件夹里重建的 STL，已由 tools/stl2glb.py
// 拆件转成 GLB（15 件 / 571 KB）。它必须在 TwinViewer 构造前拿到手 ——
// init() 是同步的，拿不到就回退到 js/unloadarm.js 的程序化模型。
const UNLOAD_GLB = CDN + 'models/unload_arm_stl.glb';

let fpsSamples = [];
let qualityDowngraded = false;

/* ============================================================
 * 加载遮罩控制
 * ============================================================ */
const overlay = $('overlay');
const ovPct = $('ov-pct');
const ovBar = $('ov-bar');
const ovSteps = $('ov-steps');

let currentPct = 0;
function setProgress(pct, text) {
  currentPct = Math.max(currentPct, Math.min(pct, 100));
  ovPct.textContent = Math.round(currentPct) + '%';
  ovBar.style.width = currentPct + '%';
  if (text) ovSteps.textContent = text;
}
function failOverlay(reason) {
  overlay.classList.add('error');
  overlay.classList.remove('done');
  ovPct.textContent = '加载失败';
  ovBar.style.background = '#f87171';
  ovBar.style.width = '100%';
  ovSteps.innerHTML = `${reason}<br><span style="font-size:10.5px;opacity:.7">请按 F12 查看控制台详细信息</span>`;
  if (!$('btn-retry')) {
    const btn = document.createElement('button');
    btn.className = 'btn-retry';
    btn.id = 'btn-retry';
    btn.textContent = '重新加载';
    btn.onclick = () => location.reload();
    overlay.appendChild(btn);
  }
}

/* ============================================================
 * 启动
 * ============================================================ */
async function boot() {
  window.__twinBooted = true;
  setProgress(4, '初始化 3D 渲染引擎…');

  // 先把下料机械手的 STL 资产拿下来（571 KB，和主模型比可以忽略）；
  // 失败不阻塞启动，只是回退成程序化模型。
  let unloadArmAsset = null;
  try {
    unloadArmAsset = await new GLTFLoader().loadAsync(UNLOAD_GLB);
    window.__unloadArmSTL = true;
  } catch (err) {
    console.warn('[Twin] 下料机械手 STL 加载失败，回退到程序化模型：', err);
    window.__unloadArmSTL = false;
  }

  const viewer = new TwinViewer($('stage'), { unloadArmAsset });
  try {
    viewer.init();
  } catch (err) {
    failOverlay('WebGL 初始化失败：' + err.message);
    return;
  }
  window.__twin = viewer;

  // 核显 / 软件渲染：加载低模并直接进入性能模式，避免掉到个位数帧率
  // 可用 ?q=high / ?q=low 手动强制画质，默认按显卡自动判定。
  /* 【第 181 轮 · 清晰度 / 加载速度的平衡】
   *   · 线上（GitHub Pages）默认用**低模**：首屏比高模少 3.7 MB，跨境慢网络下加载时间约砍半；
   *     但**不降画质** —— 之前「糊」的主因是性能模式把像素比压到 1（2x 屏上直接糊成块）并关阴影，
   *     不是低模本身。保留 devicePixelRatio（≤1.75）与阴影后，低模画面也是清楚的，只是几何细节比高模少。
   *   · ?q=high → 高模（最清楚，首次加载慢）；?q=low → 低模 + 性能模式（最快，弱机/纯看图用）。
   *   · 本机（127.0.0.1）仍按显卡自动：核显低模 + 性能模式，独显高模。 */
  const forced = new URLSearchParams(location.search).get('q');
  const online = /(^|\.)github\.io$/i.test(location.hostname);
  const tier = forced === 'high' ? 'high'
    : forced === 'low' ? 'low'
    : (online ? 'low' : viewer.hardwareTier());
  if (tier === 'low') {
    MODEL_URL = MODEL_LOW;
    // 线上默认只换低模、保留全画质；主动 ?q=low 或本机核显才进性能模式
    if (forced === 'low' || !online) viewer.setLowQuality(true);
  }
  setProgress(10, tier === 'low'
    ? '引擎就绪（轻量模型，约 1.7 MB）…'
    : '引擎就绪，正在加载孪生模型…');

  try {
    const stats = await viewer.load(MODEL_URL, {
      onStage: t => setProgress(Math.max(currentPct, 12), t),
      onProgress: ratio => {
        if (ratio < 0) {
          // 服务器未返回 Content-Length 时按字节数给出估算进度
          setProgress(Math.min(currentPct + 3, 70), '正在下载模型…');
        } else {
          setProgress(12 + ratio * 74, '正在下载并解析模型…');
        }
      }
    });

    setProgress(92, '正在生成部件树…');
    const parts = buildTree(viewer);
    await new Promise(r => requestAnimationFrame(r));
    setProgress(100, '加载完成');
    setTimeout(() => overlay.classList.add('done'), 220);

    // 顶栏与底部信息
    $('hud-parts').textContent = stats.parts;
    $('hud-tris').textContent = (stats.triangles / 10000).toFixed(0) + '万';
    $('tree-stat').textContent = `${stats.parts} 个部件 · ${stats.triangles.toLocaleString()} 三角面`;
    $('pf-count').textContent = `${stats.parts} / ${stats.materials}`;
    if (stats.size) {
      $('pf-size').textContent = stats.size.map(v => v.toFixed(2)).join(' × ') + ' m';
    }
    $('pf-model').textContent = MODEL_URL.split('/').pop();
    $('pf-time').textContent = ((performance.now() - START) / 1000).toFixed(2) + ' s';

    // 遥测
    const telemetry = new Telemetry({
      jointGrid: $('joint-grid'),
      sensorList: $('sensor-list'),
      logEl: $('log'),
      kpiOee: $('kpi-oee'),
      kpiCycle: $('kpi-cycle'),
      kpiAlarm: $('kpi-alarm'),
      chart: $('vib-chart')
    });
    telemetry.start();
    window.__telemetry = telemetry;

    // 第 38 轮：实时订单按工艺流程流转（每 100ms 推进，播放动画时与动作相位严格同步）
    const orders = new OrderFlow(viewer, telemetry, {
      card: $('order-card'),
      pill: $('order-pill'),
      pillTxt: $('order-pill-txt'),
    });
    orders.start();
    window.__orders = orders;
    telemetry.log('info', `MES 订单下达：${orders.current.id} · ${orders.current.model} × ${orders.current.qty} 件`);

    // 把孪生模型里的真实关节姿态喂给遥测面板（每 120ms 同步一次）
    setInterval(() => {
      if (viewer.readJointAngles) telemetry.realJoints = viewer.readJointAngles();
    }, 120);

    const monitor = initMonitor(viewer);
    bindDocks(viewer, telemetry, monitor);
    /* 第 185 轮：通信配置（OPC UA 虚拟数据源）—— 点位全部映射自孪生实时状态 */
    window.__comms = initComms(viewer);
    bindInfoCard(viewer);
    viewer.onSelect = mesh => {
      $('hud-sel').textContent = mesh ? mesh.name : '无';
      document.querySelectorAll('.leaf.is-active').forEach(el => el.classList.remove('is-active'));
      if (mesh) {
        const leaf = document.querySelector(`.leaf[data-name="${mesh.name}"]`);
        if (leaf) leaf.classList.add('is-active');
        showInfo(viewer, mesh);
      } else {
        $('card-info').classList.remove('show');
      }
    };
    viewer.onFps = fps => {
      $('hud-fps').textContent = fps + ' fps';
      // 自适应画质：连续 3 秒低于 26fps 自动降级一次
      fpsSamples.push(fps);
      if (fpsSamples.length > 3) fpsSamples.shift();
      if (!qualityDowngraded && fpsSamples.length === 3 && fpsSamples.every(f => f < 26)) {
        qualityDowngraded = true;
        viewer.setLowQuality(true);
        telemetry.log('info', '检测到帧率偏低，已自动切换至性能模式（关闭阴影）');
      }
    };
    window.__parts = parts;

  } catch (err) {
    window.__lastErr = err;                       // QA：便于 puppeteer 取完整栈
    console.error('[Twin] 模型加载失败', err);
    failOverlay('模型加载失败：' + (err && err.message ? err.message : '未知错误'));
  }
}
const START = performance.now();

/* ============================================================
 * 部件树
 * ============================================================ */
function groupOf(name) {
  const n = String(name || '');
  if (n.startsWith('机械臂_') || n.startsWith('补_夹爪') || n.startsWith('关节_') || n.startsWith('IRB_')) return '机械臂本体';
  if (n.startsWith('工件_')) return '工件';
  return '工作台结构';
}

function buildTree(viewer) {
  const tree = $('tree');
  tree.innerHTML = '';

  const parts = viewer.meshes.map(m => {
    const info = viewer.measure(m);
    info.mesh = m;
    // 按命名前缀归类（模型里每块都带部位前缀，比按高度猜准确）：
    //   机械臂_* / 补_夹爪_* / 关节_* / IRB_*（第 37 轮重建的手臂外形）-> 机械臂本体
    //   工件_*                        -> 工件
    //   工作台_* / 补_三色灯_*         -> 工作台结构
    info.group = groupOf(info.name);
    info.cn = (m.userData && m.userData.cn) || '';
    return info;
  });

  // 分组排序：机械臂从上到下，工作台从下到上
  const groups = { '机械臂本体': [], '工件': [], '工作台结构': [] };
  parts.forEach(p => groups[p.group].push(p));
  groups['机械臂本体'].sort((a, b) => b.centerY - a.centerY);
  groups['工件'].sort((a, b) => b.centerY - a.centerY);
  groups['工作台结构'].sort((a, b) => a.centerY - b.centerY);

  Object.entries(groups).forEach(([gname, list]) => {
    if (!list.length) return;
    const g = document.createElement('div');
    g.className = 'group';
    const head = document.createElement('div');
    head.className = 'group-head';
    head.innerHTML = `<span class="caret">▾</span><span>${gname}</span><span class="count">${list.length}</span>`;
    const listEl = document.createElement('div');
    listEl.className = 'group-list';

    list.forEach((p, i) => {
      const leaf = document.createElement('div');
      leaf.className = 'leaf';
      leaf.dataset.name = p.name;
      const friendly = `${gname === '机械臂本体' ? '臂' : '台'}-${String(i + 1).padStart(3, '0')}`;
      leaf.textContent = p.cn || (String(p.name || '').replace(/^(机械臂_|工作台_|补_|工件_|关节_)/, '')) || friendly;
      const s = p.realSize;
      leaf.title = p.name + (s ? `  ·  ${Math.round(s.x*1000)}×${Math.round(s.y*1000)}×${Math.round(s.z*1000)} mm` : '');
      leaf.onclick = () => { viewer.select(p.mesh); viewer.focusOn(p.mesh); };
      listEl.appendChild(leaf);
    });

    head.onclick = () => {
      head.classList.toggle('collapsed');
      listEl.classList.toggle('hidden');
    };
    g.appendChild(head);
    g.appendChild(listEl);
    tree.appendChild(g);
  });

  // 搜索过滤
  const search = $('tree-search');
  search.oninput = () => {
    const q = search.value.trim().toLowerCase();
    document.querySelectorAll('.group').forEach(g => {
      let visible = 0;
      g.querySelectorAll('.leaf').forEach(leaf => {
        const hit = !q || leaf.dataset.name.toLowerCase().includes(q) || leaf.textContent.includes(q);
        leaf.style.display = hit ? '' : 'none';
        if (hit) visible++;
      });
      g.style.display = visible ? '' : 'none';
      if (q && visible) {
        g.querySelector('.group-list').classList.remove('hidden');
        g.querySelector('.group-head').classList.remove('collapsed');
      }
    });
  };

  return parts;
}

/* ============================================================
 * 部件信息卡
 * ============================================================ */
function showInfo(viewer, mesh) {
  const info = viewer.measure(mesh);
  const card = $('card-info');
  card.classList.add('show');
  $('info-name').textContent = mesh.userData.cn || mesh.name;   // 有中文名就显示中文名
  $('info-tris').textContent = info.triangles.toLocaleString();
  $('info-mat').textContent = info.material;
  $('info-size').textContent = info.size;
}

function bindInfoCard(viewer) {
  $('info-close').onclick = () => viewer.clearSelection();
}

/* ============================================================
 * 底部控制条（第 179 轮）：启动全流程 / 实时速度 / 监控看板 / 急停
 * 原来的「动作演示」只是循环播 GLB 机械臂动画、与 15 段工艺无关；
 * 现在第一个按钮改为真正的流程启动（FlowAction.trigger），运行中再点 = 暂停。
 * ============================================================ */
function bindDocks(viewer, telemetry, monitor) {
  const btnFlow = $('btn-flow');
  const btnEstop = $('btn-estop');
  const speed = $('flow-speed');
  const speedVal = $('flow-speed-val');
  if (!btnFlow) return;

  const fa = () => viewer.flowAction;
  let estop = false;
  let estopItem = null;
  /* 第 185 轮：把急停状态暴露给通信配置面板（Alarm.EStop 点位读它，不复制状态） */
  window.__twinUI = { estop: () => estop };

  const refreshFlowBtn = () => {
    const st = fa() ? fa().state() : null;
    const active = !!(st && st.active);
    const paused = !!(st && st.paused);
    btnFlow.textContent = estop ? '⛔ 急停中 · 请先复位'
      : (active ? (paused ? '▶ 继续流程' : '⏸ 暂停流程') : '▶ 启动全流程');
    btnFlow.classList.toggle('on', !estop && active && !paused);
  };
  setInterval(refreshFlowBtn, 400);

  btnFlow.onclick = () => {
    if (estop) {
      telemetry && telemetry.log('warn', '急停未复位：请先点「↺ 复位急停」再启动');
      return;
    }
    if (!fa()) return;
    const st = fa().state();
    if (st.active && st.paused) {
      fa().trigger();                    // 暂停 → 继续（从冻结帧往下跑）
      telemetry && telemetry.log('info', '流程继续：' + (st.stageName || ''));
    } else if (st.active) {
      fa().stop();                       // 运行中 → 暂停冻结
      telemetry && telemetry.log('warn', '流程暂停：' + (st.stageName || '') + ' 第 ' + (st.seg + 1) + '/' + st.total + ' 段');
    } else {
      fa().trigger();                    // 待机 → 启动 10 段连续工艺
      telemetry && telemetry.log('info', '启动全流程：十段工艺连续执行（约 ' + Math.round(st.duration || 600) + ' s）');
    }
    refreshFlowBtn();
  };

  btnEstop.onclick = () => {
    if (!estop) {
      estop = true;
      const st = fa() ? fa().state() : null;
      if (fa() && st && st.active) fa().stop();
      estopItem = monitor ? monitor.addFault('安全联锁', '急停按钮触发（流程冻结）', false) : null;
      telemetry && telemetry.log('warn', '急停触发：流程已冻结，复位后可重新启动');
      btnEstop.textContent = '↺ 复位急停';
      btnEstop.classList.add('is-active');
    } else {
      estop = false;
      if (fa() && fa().active) fa().reset();
      if (monitor && estopItem) monitor.resolveFault(estopItem);
      telemetry && telemetry.log('info', '急停复位：流程已回待机');
      btnEstop.textContent = '⏻ 急停';
      btnEstop.classList.remove('is-active');
    }
    refreshFlowBtn();
  };

  // 标签开关（第 180 轮）：控制 3D 部件标签整层显示 / 隐藏
  const btnLabel = $('btn-label');
  if (btnLabel) {
    btnLabel.onclick = () => {
      const on = viewer.toggleLabels();
      btnLabel.classList.toggle('on', on);
    };
  }

  speed.addEventListener('input', () => {
    const v = viewer.setFlowSpeed(speed.value);
    speedVal.textContent = v.toFixed(2) + '×';
  });
  speed.addEventListener('change', () => {
    telemetry && telemetry.log('info', '流程速度 → ' + viewer.setFlowSpeed(speed.value).toFixed(2) + '×');
  });
  speedVal.textContent = '1.00×';

  refreshFlowBtn();
}

/* ============================================================
 * 时钟
 * ============================================================ */
setInterval(() => {
  $('clock').textContent = new Date().toLocaleTimeString('zh-CN', { hour12: false });
}, 500);

/* 全局异常兜底，避免只能看到 0% 卡死 */
window.addEventListener('error', e => {
  if (overlay.classList.contains('done')) return;
  if (e.target && e.target.tagName === 'SCRIPT') {
    failOverlay('脚本加载失败：' + (e.target.src || ''));
  }
});
window.addEventListener('unhandledrejection', e => {
  if (overlay.classList.contains('done')) return;
  failOverlay('运行异常：' + (e.reason && e.reason.message ? e.reason.message : e.reason));
});

boot();

/* 资料中心：与 3D 初始化互不阻塞，索引/文档读取失败也不影响主界面 */
initDocs().catch(err => console.warn('[资料中心] 初始化失败：', err));

/* 左右侧栏抽屉（第 152 轮）：只绑事件，不参与加载流程 */
initRails();
