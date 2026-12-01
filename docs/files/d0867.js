// 真实点击 HMI「启动」→ 按真实时间跑完五段 → 面板状态/终态核验
const puppeteer = require('puppeteer-core'), http = require('http'), path = require('path'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d);
  });
});
const wait = ms => new Promise(r => setTimeout(r, ms));
const log = m => console.log('[' + new Date().toISOString().slice(11, 19) + '] ' + m);
(async () => {
  await new Promise(r => server.listen(9261, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 900000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox', '--window-size=1500,960']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1500, height: 940 });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('http://127.0.0.1:9261/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1600);

  const pt = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, cam = v.camera;
    const btn = (v._hmiBtns || []).find(x => x.userData.hmiBtn === 'start');
    btn.updateWorldMatrix(true, false);
    const p = new T.Vector3(); btn.getWorldPosition(p);
    const r = v.renderer.domElement.getBoundingClientRect();
    p.project(cam);
    return { x: (p.x * 0.5 + 0.5) * r.width + r.left, y: (-p.y * 0.5 + 0.5) * r.height + r.top };
  });
  log('启动按钮屏幕坐标 ' + JSON.stringify(pt));
  await pg.mouse.move(pt.x, pt.y);
  await wait(120);
  await pg.mouse.down();
  await wait(70);
  await pg.mouse.up();
  await wait(400);
  log('点击后 ' + JSON.stringify(await pg.evaluate(() => { const f = window.__twin.flowAction.state(); return { active: f.active, stage: f.stage, seg: f.seg }; })));

  const t0 = Date.now();
  let lastKey = '', done = false;
  for (let i = 0; i < 220; i++) {
    await wait(1000);
    const st = await pg.evaluate(() => { const f = window.__twin.flowAction.state(); return { a: f.active, s: f.stage, seg: f.seg, e: f.elapsed }; });
    const key = st.s + '/' + st.seg;
    if (key !== lastKey) { lastKey = key; log(`stage=${st.s} seg=${st.seg} elapsed=${st.e.toFixed(1)}s`); }
    if (!st.a) { done = true; log('动画结束 elapsed=' + st.e.toFixed(1) + 's 真实耗时=' + ((Date.now() - t0) / 1000).toFixed(1) + 's'); break; }
  }
  if (!done) log('超时未结束');

  const fin = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, fa = v.flowAction;
    v.scene.updateMatrixWorld(true);
    const hb = new T.Box3().setFromObject(fa.heatSink);
    const cb = new T.Box3().setFromObject(fa.chip);
    return {
      active: fa.active, cycles: fa.cycleCount, press: fa.bondPress, vacHeld: fa.vacHeld,
      heatY: [+hb.min.y.toFixed(4), +hb.max.y.toFixed(4)],
      chipY: [+cb.min.y.toFixed(4), +cb.max.y.toFixed(4)],
      vac: fa.vac.position.toArray().map(n => +n.toFixed(3)),
      hmi: (document.querySelector('.hmi-state') || {}).textContent || '',
    };
  });
  log('终态 ' + JSON.stringify(fin));

  // 面板近景
  await pg.evaluate(() => {
    const v = window.__twin, c = v.camera;
    v.setAutoRotate(false); v.setAnimationPlaying(false);
    document.querySelectorAll('.overlay').forEach(e => e.remove());
    c.fov = 30; c.updateProjectionMatrix(); c.position.set(2.55, 2.35, -0.75);
    v.controls.target.set(1.168, 2.056, -2.029); v.controls.update();
    c.lookAt(1.168, 2.056, -2.029); c.updateMatrixWorld(true);
  });
  await wait(500);
  await pg.screenshot({ path: path.join(ROOT, '_f5_live_panel.png') });

  log('pageerror: ' + (errs.length ? errs.join(' | ') : '无'));
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
