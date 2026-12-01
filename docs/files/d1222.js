// 同一相机下三联图：只合批件 / 只补件 / 全部 —— 裁到盒台区域，放大看清每块是谁
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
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
  await new Promise(r => server.listen(9241, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'],
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1400, height: 900 });
  pg.on('pageerror', e => console.log('[pageerror] ' + e.message));
  await pg.goto('http://127.0.0.1:9241/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 800));

  await pg.evaluate(() => {
    const v = window.__twin;
    v.setAutoRotate(false); v.setAnimationPlaying(false); v.toggleLabels(false);
    document.querySelectorAll('.overlay').forEach(e => e.remove());
    v.camera.fov = 32; v.camera.updateProjectionMatrix();
    v.camera.position.set(0.11 - 0.16, 2.19 + 0.52, -1.235 + 0.72);
    v.controls.target.set(0.11, 2.22, -1.235);
    v.controls.update();

    const batch = [], patch = [];
    v.scene.traverse(o => {
      if (!o.isMesh) return;
      if (/^BATCH_/.test(o.name)) batch.push(o);
      if (/^补_/.test(o.name)) patch.push(o);
    });
    window.__vis = (w) => {
      for (const o of batch) o.visible = (w !== 'patch');
      for (const o of patch) o.visible = (w !== 'batch');
    };
  });

  const CLIP = { x: 240, y: 130, width: 780, height: 560 };
  for (const w of ['batch', 'patch', 'all']) {
    await pg.evaluate(ww => window.__vis(ww), w);
    await new Promise(r => setTimeout(r, 350));
    await pg.screenshot({ path: path.join(ROOT, '_checks/tri_' + w + '.png'), clip: CLIP });
  }

  await b.close(); server.close();
})();
