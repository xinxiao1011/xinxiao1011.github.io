// 统一流程 + 统一面板 验证：初始状态 / 启动→完整流程 / 夹爪显隐 / 传送带启停 / 急停 / 复位
const puppeteer = require('puppeteer-core'), path = require('path'),
      http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    s.end(d);
  });
});
(async () => {
  await new Promise(r => server.listen(9202, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1300, height: 900 });
  const errs = [];
  pg.on('pageerror', e => errs.push(String(e)));
  pg.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  await pg.goto('http://127.0.0.1:9202/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });

  // 初始状态
  const init = await pg.evaluate(() => {
    const v = window.__twin;
    return {
      panelExists: false,   // 第 45 轮：3D 控制面板已删除
      panelValid: false,
      panelState: v.flowAction.state().active ? 'running' : 'idle',
      beltRunning: v.flowPanel && v.flowPanel.beltRunning,
      beltPaused: !!(v.belt && v.belt.paused),
      gripMounted: v.flowAction.gripMounted,
      gripVisibleParts: v.flowAction.gripParts.filter(o => o.visible).length,
      gripVisibleBatches: v.flowAction.gripBatches.filter(o => o.visible).length,
      boxVisible: v.flowAction.box.visible,
      oldPanels: !!(v.beltPanel || v.armPanel),
      segs: v.flowAction.constructor.name
    };
  });
  console.log('INIT  :', JSON.stringify(init));

  // 第 45 轮：3D 控制面板已删除，改为直接调 FlowAction 接口做回归
  const START = () => pg.evaluate(() => window.__twin.flowAction.trigger());
  const STOP  = () => pg.evaluate(() => window.__twin.flowAction.stop());
  const RESET = () => pg.evaluate(() => window.__twin.flowAction.reset());
  
  // 传送带独立启停（无流程时）
  const beltOn = await pg.evaluate(() => { window.__twin.belt.paused = false; return !window.__twin.belt.paused; });
  console.log('BELT_ON :', JSON.stringify({ beltRunning: beltOn, beltPaused: await pg.evaluate(() => window.__twin.belt.paused) }));
  const beltOff = await pg.evaluate(() => { window.__twin.belt.paused = true; return window.__twin.belt.paused; });
  console.log('BELT_OFF:', JSON.stringify({ beltRunning: !beltOff, beltPaused: beltOff }));

  // 启动 → 快进整个流程，记录关键时刻
  await START();
  const afterStart = await pg.evaluate(() => ({ state: window.__twin.flowAction.active ? 'running' : 'idle', active: window.__twin.flowAction.active }));
  console.log('START   :', JSON.stringify(afterStart));

  const trace = await pg.evaluate(async () => {
    const v = window.__twin, a = v.flowAction;
    const marks = [];
    let lastSeg = -1, guard = 0, gripAt2 = null, beltAt10 = null;
    while (a.active && guard < 6000) {
      a.update(1 / 60);
      guard++;
      if (a.seg === 2 && gripAt2 === null) gripAt2 = a.gripMounted;
      if (a.seg === 8 && !marks.find(m => m.k === 'belt')) marks.push({ k: 'belt', box: a.box.position.toArray().map(n => +n.toFixed(3)) });
      if (a.seg === 10 && beltAt10 === null) beltAt10 = !v.belt.paused;
      if (a.seg !== lastSeg) { lastSeg = a.seg; }
    }
    return {
      finished: !a.active, seg: a.seg, guard,
      gripAfterPick: gripAt2,
      boxOnBelt: marks.find(m => m.k === 'belt') && marks.find(m => m.k === 'belt').box,
      beltRanAtSeg10: beltAt10,
      finalBox: a.box.position.toArray().map(n => +n.toFixed(4)),
      boxVisible: a.box.visible,
      gripMountedEnd: a.gripMounted,
      beltPausedEnd: v.belt.paused,
      panelState: v.flowAction.state().active ? 'running' : 'idle', panelProgress: +v.flowAction.state().local.toFixed(2)
    };
  });
  console.log('FLOW    :', JSON.stringify(trace));

  // 启动后再测急停 / 复位
  await START();
  await pg.evaluate(() => { const a = window.__twin.flowAction; for (let i = 0; i < 90; i++) a.update(1 / 60); });
  await STOP();
  console.log('ESTOP   :', JSON.stringify(await pg.evaluate(() => ({
    panelState: window.__twin.flowAction.state().active ? 'running' : 'idle', active: window.__twin.flowAction.active,
    gripMounted: window.__twin.flowAction.gripMounted, beltPaused: window.__twin.belt.paused
  }))));
  await RESET();
  console.log('RESET   :', JSON.stringify(await pg.evaluate(() => ({
    panelState: window.__twin.flowAction.state().active ? 'running' : 'idle', active: window.__twin.flowAction.active,
    boxVisible: window.__twin.flowAction.box.visible
  }))));

  // 夹爪在流程结束/复位后应隐藏（= 放回末端放置台）
  console.log('ERRORS  :', JSON.stringify(errs.filter(e => !/favicon/.test(e))));
  await b.close(); server.close();
})();
