const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream' }); s.end(d); });
});
(async () => {
  await new Promise(r => server.listen(8986, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1000, height: 800 });
  await pg.goto('http://127.0.0.1:8986/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 800));
  const views = [
    ['o0', 0], ['o45', 45], ['o90', 90], ['o135', 135], ['o180', 180], ['o225', 225], ['o270', 270], ['o315', 315],
  ];
  for (const [nm, deg] of views) {
    await pg.evaluate((deg) => {
      const v = window.__twin;
      v.animActions.forEach(a => { a.paused = false; a.play(); });
      v.mixer.setTime(0);
      v.animActions.forEach(a => { a.paused = true; });
      v.scene.updateMatrixWorld(true);
      // 场景中心：用整机包围盒
      let mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
      v.scene.traverse(o => {
        if (!o.isMesh || !o.visible) return;
        o.geometry.computeBoundingBox();
        const bb = o.geometry.boundingBox;
        for (let i = 0; i < 8; i++) {
          const p = new (o.position.constructor)(i & 1 ? bb.max.x : bb.min.x, i & 2 ? bb.max.y : bb.min.y, i & 4 ? bb.max.z : bb.min.z);
          p.applyMatrix4(o.matrixWorld); p.project(v.camera);
        }
      });
      const r = 1.5, th = deg * Math.PI / 180;
      const T = [0, 1.05, 0];
      v.controls.minDistance = 0.05;
      v.controls.target.set(T[0], T[1], T[2]);
      v.camera.position.set(T[0] + r * Math.sin(th), T[1] + 0.75, T[2] + r * Math.cos(th));
      v.camera.updateProjectionMatrix(); v.controls.update();
    }, deg);
    await new Promise(r => setTimeout(r, 600));
    await pg.screenshot({ path: path.join(ROOT, '_checks', nm + '.png') });
    console.log('SHOT', nm);
  }
  await b.close(); server.close();
})();
