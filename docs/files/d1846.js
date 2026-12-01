const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream' }); s.end(d);
  });
});
(async () => {
  await new Promise(r => server.listen(8938, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1500, height: 1000 });
  await pg.goto('http://127.0.0.1:8938/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 600));
  const shots = [
    ['m8_rest',   [1.60, -2.90, 1.90], [0.50, -1.30, 1.40], 0],
    ['m8_elbow',  [1.35, -2.10, 1.85], [0.46, -1.28, 1.55], 3.2],
    ['m8_elbow2', [1.05, -2.35, 1.95], [0.52, -1.35, 1.50], 5.5],
    ['m8_heat',   [0.95, -2.05, 1.62], [0.51, -1.32, 0.94], 0],
    ['m8_rearR',  [1.75, -1.15, 1.62], [1.02, -0.36, 1.05], 0],
    ['m8_wide',   [2.10, -3.05, 2.30], [0.60, -1.05, 1.00], 0]
  ];
  for (const [nm, cam, tgt, t] of shots) {
    await pg.evaluate((cam, tgt, t) => {
      const v = window.__twin, s = v.normalizeScale, p = v.root.position;
      if (v.mixer && v.animActions) { v.animActions.forEach(a => a.paused = true); v.mixer.setTime(t); }
      const cv = b => [p.x + b[0] * s, p.y + b[2] * s, p.z - b[1] * s];
      const C = cv(cam), T = cv(tgt);
      v.camera.position.set(C[0], C[1], C[2]);
      v.controls.target.set(T[0], T[1], T[2]);
      v.camera.near = 0.001; v.camera.far = 100; v.camera.updateProjectionMatrix();
      v.controls.update();
    }, cam, tgt, t);
    await new Promise(r => setTimeout(r, 800));
    await pg.screenshot({ path: path.join(ROOT, '_checks', nm + '.png') });
    console.log('SHOT', nm);
  }
  await b.close(); server.close();
})();
