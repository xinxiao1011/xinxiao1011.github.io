const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream' }); s.end(d); });
});
(async () => {
  await new Promise(r => server.listen(8979, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1500, height: 1000 });
  await pg.goto('http://127.0.0.1:8979/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 700));
  const shots = [
    ['s_lamp',    [0.98, -1.12, 1.32], [0.38, -0.30, 0.92], 0.0],
    ['s_lamp2',   [0.20, -1.05, 1.55], [0.38, -0.30, 0.90], 0.0],
    ['s_grip1',   [0.95, -1.75, 1.42], [0.52, -1.33, 1.22], 0.0],
    ['s_grip52',  [0.82, -1.70, 1.14], [1.01, -1.28, 0.93], 2.125],
  ];
  for (const [nm, cam, tgt, t] of shots) {
    await pg.evaluate((cam, tgt, t) => {
      const v = window.__twin, s = v.normalizeScale, p = v.root.position;
      v.animActions.forEach(a => { a.paused = false; a.play(); });
      v.mixer.setTime(t);
      v.animActions.forEach(a => { a.paused = true; });
      v.scene.updateMatrixWorld(true);
      const cv = b => [p.x + b[0]*s, p.y + b[2]*s, p.z - b[1]*s];
      const C = cv(cam), T = cv(tgt);
      v.controls.minDistance = 0.05;
      v.camera.position.set(C[0], C[1], C[2]);
      v.controls.target.set(T[0], T[1], T[2]);
      v.camera.updateProjectionMatrix(); v.controls.update();
      const g = v.scene.getObjectByName('补_三色灯_立柱');
      const q = g ? g.getWorldPosition(new g.position.constructor()) : null;
      return q ? [+q.x.toFixed(2), +q.y.toFixed(2), +q.z.toFixed(2)] : null;
    }, cam, tgt, t).then(r => console.log('GRIPWORLD', nm, JSON.stringify(r)));
    await new Promise(r => setTimeout(r, 700));
    await pg.screenshot({ path: path.join(ROOT, '_checks', nm + '.png') });
    console.log('SHOT', nm);
  }
  await b.close(); server.close();
})();
