const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream' }); s.end(d); });
});
(async () => {
  await new Promise(r => server.listen(8988, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1100, height: 900 });
  await pg.goto('http://127.0.0.1:8988/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 800));
  const views = [
    ['q_front', [0, 0.25, -1.35]], ['q_back', [0, 0.25, 1.35]],
    ['q_left', [-1.35, 0.25, 0]], ['q_right', [1.35, 0.25, 0]],
  ];
  for (const [nm, off] of views) {
    const c = await pg.evaluate((off) => {
      const v = window.__twin;
      v.animActions.forEach(a => { a.paused = false; a.play(); });
      v.mixer.setTime(0);
      v.animActions.forEach(a => { a.paused = true; });
      v.scene.updateMatrixWorld(true);
      const base = v.scene.getObjectByName('机械臂_大臂01');
      const T = base.getWorldPosition(new (v.scene.position.constructor)());
      v.controls.minDistance = 0.05;
      v.controls.target.set(T.x, T.y - 0.28, T.z);
      v.camera.position.set(T.x + off[0], T.y - 0.28 + off[1], T.z + off[2]);
      v.camera.updateProjectionMatrix(); v.controls.update();
      return [T.x, T.y, T.z];
    }, off);
    console.log('T', nm, JSON.stringify(c.map(x => +x.toFixed(2))));
    await new Promise(r => setTimeout(r, 700));
    await pg.screenshot({ path: path.join(ROOT, '_checks', nm + '.png') });
    console.log('SHOT', nm);
  }
  await b.close(); server.close();
})();
