const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream' }); s.end(d); });
});
(async () => {
  await new Promise(r => server.listen(8985, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1400, height: 1000 });
  await pg.goto('http://127.0.0.1:8985/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 800));

  // 1) 整机默认视角
  await pg.evaluate(() => { const v = window.__twin; v.resetView(); });
  await new Promise(r => setTimeout(r, 900));
  await pg.screenshot({ path: path.join(ROOT, '_checks', 'x_wide.png') });
  console.log('SHOT x_wide');

  // 2/3) 夹爪特写：自动按夹爪包围盒取景
  const shots = [
    ['x_grip_open',  0.00, 3.0, [0.60, 0.02, 0.80]],
    ['x_grip_low',   0.00, 3.0, [0.30, -0.55, 0.82]],
    ['x_grip_close', 2.20, 3.2, [0.62, 0.02, 0.78]],
  ];
  for (const [nm, t, k, dir] of shots) {
    await pg.evaluate((t, k, dir) => {
      const v = window.__twin;
      v.animActions.forEach(a => { a.paused = false; a.play(); });
      v.mixer.setTime(t);
      v.animActions.forEach(a => { a.paused = true; });
      v.scene.updateMatrixWorld(true);
      let mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
      v.scene.traverse(o => {
        if (!o.isMesh || !o.name.startsWith('补_夹爪')) return;
        o.geometry.computeBoundingBox();
        const bb = o.geometry.boundingBox;
        for (let i = 0; i < 8; i++) {
          const p = new (o.position.constructor)(i & 1 ? bb.max.x : bb.min.x, i & 2 ? bb.max.y : bb.min.y, i & 4 ? bb.max.z : bb.min.z);
          p.applyMatrix4(o.matrixWorld);
          mn = [Math.min(mn[0], p.x), Math.min(mn[1], p.y), Math.min(mn[2], p.z)];
          mx = [Math.max(mx[0], p.x), Math.max(mx[1], p.y), Math.max(mx[2], p.z)];
        }
      });
      const C = [(mn[0] + mx[0]) / 2, (mn[1] + mx[1]) / 2, (mn[2] + mx[2]) / 2];
      const S = Math.max(mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]);
      const d = S * k;
      const L = Math.hypot(dir[0], dir[1], dir[2]);
      v.controls.minDistance = 0.01;
      v.controls.target.set(C[0], C[1], C[2]);
      v.camera.position.set(C[0] + d * dir[0] / L, C[1] + d * dir[1] / L, C[2] + d * dir[2] / L);
      v.camera.updateProjectionMatrix(); v.controls.update();
      return { C: C.map(x => +x.toFixed(2)), S: +S.toFixed(3) };
    }, t, k, dir).then(r => console.log('BOX', nm, JSON.stringify(r)));
    await new Promise(r => setTimeout(r, 900));
    await pg.screenshot({ path: path.join(ROOT, '_checks', nm + '.png') });
    console.log('SHOT', nm);
  }
  await b.close(); server.close();
})();
