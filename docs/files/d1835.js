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
  await new Promise(r => server.listen(8937, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1500, height: 1000 });
  await pg.goto('http://127.0.0.1:8937/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 500));

  // 冻结动画到第 1 帧，便于比对
  await pg.evaluate(() => {
    const v = window.__twin;
    if (v.mixer) { v.animActions.forEach(a => a.paused = true); v.mixer.setTime(0); }
  });

  const shots = [
    ['v2_waist', [0.95, -1.72, 1.22], [0.46, -1.02, 1.15]],
    ['v2_waist2', [0.20, -1.75, 1.30], [0.46, -1.02, 1.12]],
    ['v2_heat', [1.52, -1.30, 1.52], [1.00, -0.66, 0.92]],
    ['v2_right', [1.35, -0.05, 1.55], [0.95, -0.50, 0.95]],
    ['v2_grip', [0.80, -1.95, 2.05], [0.46, -1.33, 1.42]],
    ['v2_wide', [2.30, -3.10, 2.60], [0.60, -1.00, 0.95]]
  ];
  for (const [nm, cam, tgt] of shots) {
    await pg.evaluate((cam, tgt) => {
      const v = window.__twin, s = v.normalizeScale, p = v.root.position;
      const cv = b => [p.x + b[0] * s, p.y + b[2] * s, p.z - b[1] * s];
      const C = cv(cam), T = cv(tgt);
      v.camera.position.set(C[0], C[1], C[2]);
      v.controls.target.set(T[0], T[1], T[2]);
      v.camera.near = 0.001; v.camera.far = 100; v.camera.updateProjectionMatrix();
      v.controls.update();
    }, cam, tgt);
    await new Promise(r => setTimeout(r, 700));
    await pg.screenshot({ path: path.join(ROOT, '_checks', nm + '.png') });
    console.log('SHOT', nm);
  }
  await b.close(); server.close();
})();
