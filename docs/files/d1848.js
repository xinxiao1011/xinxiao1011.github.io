const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream' }); s.end(d); });
});
const CAMS = [
  ['a', [0.95, -1.52, 1.24], [0.55, -1.16, 1.16]],
  ['b', [0.86, -1.80, 1.16], [0.53, -1.28, 1.18]],
  ['c', [1.02, -1.30, 1.32], [0.54, -1.06, 1.12]],
];
(async () => {
  await new Promise(r => server.listen(8995, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 900 });
  await pg.goto('http://127.0.0.1:8995/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 900));
  for (const [nm, cam, tgt] of CAMS) {
    await pg.evaluate((cam, tgt) => {
      const v = window.__twin, s = v.normalizeScale, p = v.root.position;
      v.animActions.forEach(a => { a.paused = false; a.play(); });
      v.mixer.setTime(0);
      v.animActions.forEach(a => { a.paused = true; });
      v.scene.updateMatrixWorld(true);
      const cv = b => [p.x + b[0] * s, p.y + b[2] * s, p.z - b[1] * s];
      const C = cv(cam), T = cv(tgt);
      v.controls.minDistance = 0.05;
      v.camera.position.set(C[0], C[1], C[2]);
      v.controls.target.set(T[0], T[1], T[2]);
      v.camera.updateProjectionMatrix(); v.controls.update();
    }, cam, tgt);
    await new Promise(r => setTimeout(r, 600));
    await pg.screenshot({ path: path.join(ROOT, '_checks', 'm_' + nm + '.png') });
    console.log('SHOT', nm);
  }
  await b.close(); server.close();
})();
