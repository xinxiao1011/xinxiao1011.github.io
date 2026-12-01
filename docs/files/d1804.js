// 第 84 轮交付图：STL 版下料机械手在原位的五个机位（关掉标签拍结构，另出一张默认视角）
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
(async () => {
  await new Promise(r => server.listen(9346, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 900000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1180, height: 860 });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('http://127.0.0.1:9346/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1700);

  const ok = await pg.evaluate(() => !!(window.__twin.unloadArm && window.__twin.unloadArm.source === 'stl'));
  console.log('STL 版已装配：', ok);

  await pg.evaluate(() => window.__twin.toggleLabels(false));
  const views = [
    ['s84_wide',  [2.30, 3.05, 1.30], [1.03, 2.00, 2.16], 40],
    ['s84_front', [1.03, 2.12, 1.02], [1.03, 2.12, 2.16], 36],
    ['s84_left',  [-0.02, 2.20, 2.18], [1.03, 2.12, 2.16], 36],
    ['s84_back',  [1.03, 2.30, 3.30], [1.03, 2.10, 2.16], 38],
    ['s84_grip',  [1.62, 2.02, 1.12], [1.26, 2.06, 2.14], 30],
    ['s84_top',   [1.03, 3.30, 2.20], [1.03, 2.05, 2.17], 40],
  ];
  for (const [n, pos, tgt, fov] of views) {
    const real = await pg.evaluate(([p2, t2, f2]) => {
      const v = window.__twin;
      v.camera.fov = f2; v.camera.updateProjectionMatrix();
      v.controls.target.set(t2[0], t2[1], t2[2]);
      v.camera.position.set(p2[0], p2[1], p2[2]);
      v.camera.lookAt(v.controls.target); v.controls.update();
      return [v.camera.position.x, v.camera.position.y, v.camera.position.z].map(x => +x.toFixed(3));
    }, [pos, tgt, fov]);
    await wait(320);
    await pg.screenshot({ path: path.join(ROOT, `_checks/${n}.png`) });
    console.log('  shot', n, '相机实测', real);
  }
  // 默认视角（带标签）
  await pg.evaluate(() => { window.__twin.toggleLabels(true); window.__twin.resetView(); });
  await wait(500);
  await pg.screenshot({ path: path.join(ROOT, '_checks/s84_scene.png') });
  console.log('  shot s84_scene');
  console.log('pageerror:', errs.length ? errs.join('\n') : '无');
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
