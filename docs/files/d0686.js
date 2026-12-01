// 两只夹爪特写对比：node tools/qa/grip_compare.js
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
(async () => {
  await new Promise(r => server.listen(9134, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 1100 });
  await pg.goto('http://127.0.0.1:9134/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  const shots = [
    { out: '_grip_wrist.png', t: [-0.2669, 2.9866, 0.3731], d: 0.62 },
    { out: '_grip_unload.png', t: [1.1585, 2.1153, 2.0518], d: 0.62 },
  ];
  for (const s of shots) {
    await pg.evaluate(async (T, D) => {
      const v = window.__twin; v.setAutoRotate(false);
      v.toggleLabels && v.toggleLabels(false);
      if (v.labelLayer) v.labelLayer.style.display = 'none';
      document.querySelectorAll('.overlay').forEach(e => e.remove());
      v.controls.minDistance = 0.001; v.controls.maxDistance = 1e4;
      v.camera.fov = 22; v.camera.updateProjectionMatrix();
      v.camera.position.set(T[0] + D * 0.30, T[1] - D * 0.06, T[2] + D * 0.95);
      v.controls.target.set(T[0], T[1], T[2]);
      v.camera.updateMatrixWorld(true); v.controls.update();
    }, s.t, s.d);
    await new Promise(r => setTimeout(r, 450));
    const r = await pg.evaluate(() => { const r = window.__twin.renderer.domElement.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)]; });
    await pg.screenshot({ path: path.join(ROOT, s.out), clip: { x: r[0], y: r[1], width: r[2], height: r[3] } });
    console.log('shot', s.out);
  }
  await b.close(); server.close();
})();
