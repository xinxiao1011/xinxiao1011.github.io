const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream' }); s.end(d); });
});
(async () => {
  await new Promise(r => server.listen(8983, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1300, height: 1000 });
  await pg.goto('http://127.0.0.1:8983/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 700));
  // 相机直接按“夹爪世界位置 + three 坐标偏移”摆，避免坐标换算误差
  const shots = [
    ['v_grip_open_3q', [0.16, -0.02, 0.20], 0.00],
    ['v_grip_open_fr', [0.02, -0.04, 0.26], 0.00],
    ['v_grip_closed',  [0.16, 0.00, 0.18], 2.17],
    ['v_grip_carry',   [0.18, 0.02, 0.22], 5.00],
    ['v_wide',         null, 0.00],
  ];
  for (const [nm, off, t] of shots) {
    await pg.evaluate((off, t) => {
      const v = window.__twin;
      v.animActions.forEach(a => { a.paused = false; a.play(); });
      v.mixer.setTime(t);
      v.animActions.forEach(a => { a.paused = true; });
      v.scene.updateMatrixWorld(true);
      const V = v.scene.getObjectByName('补_夹爪_蓝色本体').getWorldPosition(new (v.scene.position.constructor)());
      v.controls.minDistance = 0.03;
      if (off) {
        v.controls.target.set(V.x, V.y - 0.09, V.z);
        v.camera.position.set(V.x + off[0], V.y - 0.09 + off[1], V.z + off[2]);
      } else {
        v.controls.target.set(0, 1.0, 0);
        v.camera.position.set(2.6, 2.4, 3.2);
      }
      v.camera.updateProjectionMatrix(); v.controls.update();
      return [V.x, V.y, V.z];
    }, off, t).then(r => console.log('PALMW', nm, JSON.stringify(r.map(x => +x.toFixed(2)))));
    await new Promise(r2 => setTimeout(r2, 800));
    await pg.screenshot({ path: path.join(ROOT, '_checks', nm + '.png') });
    console.log('SHOT', nm);
  }
  await b.close(); server.close();
})();
