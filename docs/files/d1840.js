const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream' }); s.end(d); });
});
(async () => {
  await new Promise(r => server.listen(8984, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1300, height: 1000 });
  await pg.goto('http://127.0.0.1:8984/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 700));
  const shots = [['w_open_3q', 0.00, 1.9], ['w_open_fr', 0.00, 1.5], ['w_closed', 2.17, 1.9], ['w_carry', 5.00, 1.9]];
  for (const [nm, t, dist] of shots) {
    const info = await pg.evaluate((t, dist) => {
      const v = window.__twin;
      v.animActions.forEach(a => { a.paused = false; a.play(); });
      v.mixer.setTime(t);
      v.animActions.forEach(a => { a.paused = true; });
      v.scene.updateMatrixWorld(true);
      const THREE = v.THREE || window.THREE;
      const box = new (v.scene.constructor === Object ? Object : Object)();
      // 用 three 的 Box3（从任一几何体拿构造器不可靠，直接用 math 包）
      let mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
      v.scene.traverse(o => {
        if (!o.isMesh || !o.name.startsWith('补_夹爪')) return;
        o.geometry.computeBoundingBox();
        const bb = o.geometry.boundingBox;
        for (let i = 0; i < 8; i++) {
          const p = new (o.position.constructor)(
            i & 1 ? bb.max.x : bb.min.x, i & 2 ? bb.max.y : bb.min.y, i & 4 ? bb.max.z : bb.min.z);
          p.applyMatrix4(o.matrixWorld);
          mn = [Math.min(mn[0], p.x), Math.min(mn[1], p.y), Math.min(mn[2], p.z)];
          mx = [Math.max(mx[0], p.x), Math.max(mx[1], p.y), Math.max(mx[2], p.z)];
        }
      });
      const C = [(mn[0]+mx[0])/2, (mn[1]+mx[1])/2, (mn[2]+mx[2])/2];
      const S = Math.max(mx[0]-mn[0], mx[1]-mn[1], mx[2]-mn[2]);
      const d = S * dist;
      v.controls.minDistance = 0.01;
      v.controls.target.set(C[0], C[1], C[2]);
      v.camera.position.set(C[0] + d * 0.62, C[1] + d * 0.22, C[2] + d * 0.75);
      v.camera.updateProjectionMatrix(); v.controls.update();
      return { C: C.map(x => +x.toFixed(3)), S: +S.toFixed(3) };
    }, t, dist);
    console.log('GRIPBOX', nm, JSON.stringify(info));
    await new Promise(r2 => setTimeout(r2, 800));
    await pg.screenshot({ path: path.join(ROOT, '_checks', nm + '.png') });
    console.log('SHOT', nm);
  }
  await b.close(); server.close();
})();
