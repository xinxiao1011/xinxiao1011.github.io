// 第 65 轮验证：盒台两格（第一格常驻 / 第三格被夹走）三阶段截图
// 用法: node cassette_three.js [idle|grab|end|all]
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => { let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html'; fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); }); });

const MODE = process.argv[2] || 'all';
// 用户截图机位：台后上方往前看（屏幕左 = 世界 +x）
const CAM = { p: (process.env.CAM_P || '0.42,3.05,-2.30').split(',').map(Number), t: (process.env.CAM_T || '0.10,2.14,-1.18').split(',').map(Number) };
const CAM_WIDE = { p: [1.35, 3.10, -1.05], t: [0.30, 2.10, -0.20] };

(async () => {
  await new Promise(r => server.listen(9214, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 900 });
  pg.on('pageerror', e => console.log('[pageerror] ' + e.message));
  await pg.goto('http://127.0.0.1:9214/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 700));

  const setCam = async (c, labels) => {
    await pg.evaluate((p, t, lab) => {
      const v = window.__twin;
      v.toggleLabels(lab);
      document.querySelectorAll('.overlay').forEach(e => e.remove());
      v.camera.position.set(p[0], p[1], p[2]);
      if (v.controls) { v.controls.target.set(t[0], t[1], t[2]); v.controls.update(); }
      v.camera.lookAt(t[0], t[1], t[2]);
      if (v.renderOnce) v.renderOnce();
    }, c.p, c.t, labels);
    await new Promise(r => setTimeout(r, 420));
  };

  if (MODE === 'idle' || MODE === 'all') {
    await setCam(CAM, false);
    await pg.screenshot({ path: path.join(ROOT, '_checks/cas_idle.png') });
    console.log('saved _checks/cas_idle.png');
  }

  if (MODE === 'grab' || MODE === 'all') {
    await pg.evaluate(() => { const v = window.__twin; v.flowAction.reset(); v.flowAction.trigger(); });
    await pg.waitForFunction(() => window.__twin.flowAction.state().seg >= 4, { timeout: 90000, polling: 50 });
    await new Promise(r => setTimeout(r, +(process.env.GRAB_WAIT || 800)));
    await setCam(CAM, false);
    await pg.screenshot({ path: path.join(ROOT, '_checks/cas_grab.png') });
    console.log('saved _checks/cas_grab.png');
  }

  if (MODE === 'end' || MODE === 'all') {
    const st = await pg.evaluate(() => window.__twin.flowAction.state());
    if (st.active) {
      await pg.waitForFunction(() => !window.__twin.flowAction.state().active, { timeout: 120000, polling: 100 });
    }
    await new Promise(r => setTimeout(r, 600));
    await setCam(CAM, false);
    await pg.screenshot({ path: path.join(ROOT, '_checks/cas_end_cell.png') });
    await setCam(CAM_WIDE, true);
    await pg.screenshot({ path: path.join(ROOT, '_checks/cas_end_wide.png') });
    console.log('saved _checks/cas_end_cell.png / cas_end_wide.png');
  }

  await b.close(); server.close();
})();
