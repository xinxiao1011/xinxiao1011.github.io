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
  await new Promise(r => server.listen(8961, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1500, height: 1000 });
  await pg.goto('http://127.0.0.1:8961/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 600));
  const shots = [
    ['nc_wide',     [2.05, -2.95, 2.10], [0.66, -1.15, 1.00], 0],
    ['nc_lamp',     [1.55, -0.95, 1.45], [0.86, -0.46, 0.95], 0],
    ['nc_lamp2',    [1.25, -1.15, 1.28], [0.80, -0.50, 0.95], 0],
    ['nc_lamp3',    [1.05, -0.10, 1.55], [0.80, -0.48, 0.98], 0],
    ['nc_grip1',    [0.75, -1.95, 1.55], [0.52, -1.33, 1.24], 0],
    ['nc_grip52',   [0.80, -1.72, 1.16], [1.01, -1.28, 0.93], 2.125],
  ];
  for (const [nm, cam, tgt, t] of shots) {
    await pg.evaluate((cam, tgt, t) => {
      const v = window.__twin, s = v.normalizeScale, p = v.root.position;
      if (v.mixer && v.animActions) { v.animActions.forEach(a => { a.paused = false; a.play(); }); v.mixer.setTime(t); v.animActions.forEach(a => { a.paused = true; }); }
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
