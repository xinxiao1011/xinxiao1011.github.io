/**
 * 第 139 轮出图：HMI 屏幕上的「订单一」任务指令
 *   s139_idle.png    待机：屏幕上一条「订单一」卡片（▶ 执行）
 *   s139_run.png     运行中：卡片描边转绿、进度条走动、副行显示流程/段号/动作
 *   s139_done.png    完成：100%
 *   s139_wide.png    标准机位下的机台全貌（屏幕在画面里的样子）
 */
const puppeteer = require('puppeteer-core');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = process.cwd(); const PORT = 9651;
const OUT = 'tools/qa/_scratch/round139';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg' };
const srv = http.createServer((q, r) => {
  let u = decodeURIComponent(q.url.split('?')[0]); if (u === '/') u = '/index.html';
  fs.readFile(path.join(ROOT, u), (e, d) => {
    if (e) { r.writeHead(404); return r.end('nf'); }
    r.writeHead(200, { 'Content-Type': MIME[path.extname(u)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    r.end(d);
  });
});

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  await new Promise(r => srv.listen(PORT, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', args: ['--no-sandbox', '--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'],
  });
  const pg = await b.newPage();
  await pg.setViewport({ width: 1400, height: 900, deviceScaleFactor: 2 });
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 3600));

  // 隐藏所有 DOM 面板，只留三维画面
  await pg.evaluate(() => {
    const cv = document.querySelector('canvas');
    document.querySelectorAll('body *').forEach(e => { if (e === cv || e.contains(cv)) return; e.style.visibility = 'hidden'; });
    const v = window.__twin;
    v.toggleLabels && v.toggleLabels(false);
    v.controls.minDistance = 0.02; v.controls.maxDistance = 60;
  });
  await new Promise(r => setTimeout(r, 300));

  // 机位：正对 HMI 屏幕
  const placeCam = async (dist) => {
    await pg.evaluate((d) => {
      const v = window.__twin, T = window.__THREE;
      const sc = v._hmiBuilt.screen.getWorldPosition(new T.Vector3());
      const n = new T.Vector3(0.8310, 0.5562, 0);         // 斜面法线
      const up = new T.Vector3(-0.5562, 0.8310, 0);       // 斜面视觉上方
      v.camera.up.copy(up);
      v.camera.position.copy(sc).add(n.multiplyScalar(d));
      v.controls.target.copy(sc);
      v.camera.lookAt(sc);
      v.controls.update(); v.camera.updateMatrixWorld(true);
    }, dist);
    await new Promise(r => setTimeout(r, 350));
  };

  await placeCam(0.42);
  await pg.screenshot({ path: path.join(OUT, 's139_idle.png') });
  console.log('saved idle');

  // 启动 → 推进到流程四附近（约 200 s）
  await pg.evaluate(() => {
    const fa = window.__twin.flowAction;
    fa.trigger();
    for (let i = 0; i < 60 * 200; i++) fa.update(1 / 60);
  });
  await new Promise(r => setTimeout(r, 400));
  const mid = await pg.evaluate(() => {
    const built = window.__twin._hmiBuilt, fa = window.__twin.flowAction, st = fa.state();
    built.setProgress(st.elapsed / st.duration, { elapsed: st.elapsed, dur: st.duration });
    return built.screenState;
  });
  await new Promise(r => setTimeout(r, 250));
  await pg.screenshot({ path: path.join(OUT, 's139_run.png') });
  console.log('saved run', JSON.stringify(mid));

  // 跑完
  await pg.evaluate(() => {
    const fa = window.__twin.flowAction;
    for (let i = 0; i < 60 * 500 && fa.active; i++) fa.update(1 / 60);
  });
  await new Promise(r => setTimeout(r, 400));
  const done = await pg.evaluate(() => window.__twin._hmiBuilt.screenState);
  await pg.screenshot({ path: path.join(OUT, 's139_done.png') });
  console.log('saved done', JSON.stringify(done));

  // 标准机位全貌
  await pg.evaluate(() => { window.__twin.resetView && window.__twin.resetView(); });
  await new Promise(r => setTimeout(r, 900));
  await pg.screenshot({ path: path.join(OUT, 's139_wide.png') });
  console.log('saved wide');

  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
