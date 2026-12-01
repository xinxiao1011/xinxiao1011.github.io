const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
(async () => {
  await new Promise(r => server.listen(9104, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 860 });
  await pg.goto('http://127.0.0.1:9104/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 800));

  for (const fr of [1, 52, 120]) {
    await pg.evaluate((fr) => {
      const v = window.__twin;
      v.setAutoRotate(false);
      v.animActions.forEach(a => { a.paused = false; a.play(); });
      v.mixer.setTime(fr / 30);
      v.animActions.forEach(a => { a.paused = true; });
      v.scene.updateMatrixWorld(true);
      const s = v.normalizeScale, p = v.root.position;
      const cv = a => [p.x + a[0] * s, p.y + a[2] * s, p.z - a[1] * s];
      const C = cv([1.00, -1.45, 0.90]);
      v.controls.minDistance = 0.02;
      v.camera.position.set(C[0] - 0.95, C[1] + 1.28, C[2] + 1.55);
      v.controls.target.set(C[0] + 0.02, C[1] + 0.02, C[2] - 0.02);
      v.camera.updateProjectionMatrix(); v.controls.update();
    }, fr);
    await new Promise(r => setTimeout(r, 500));
    await pg.screenshot({ path: path.join(ROOT, '_checks', 'belt_f' + fr + '.png') });
    console.log('SHOT belt_f' + fr);
  }
  await b.close(); server.close();
})();
