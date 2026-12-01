const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream' }); s.end(d); });
});
(async () => {
  await new Promise(r => server.listen(8987, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1400, height: 900 });
  await pg.goto('http://127.0.0.1:8987/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 800));
  const views = [['p0', 0, 1.0], ['p90', 90, 1.0], ['p180', 180, 1.0], ['p270', 270, 1.0]];
  for (const [nm, deg, k] of views) {
    await pg.evaluate((deg, k) => {
      const v = window.__twin;
      v.resetView();
      v.scene.updateMatrixWorld(true);
      const T = v.controls.target.clone();
      const off = v.camera.position.clone().sub(T);
      const r = Math.hypot(off.x, off.z) * k;
      const th = Math.atan2(off.x, off.z) + deg * Math.PI / 180;
      v.camera.position.set(T.x + r * Math.sin(th), T.y + off.y * k, T.z + r * Math.cos(th));
      v.camera.updateProjectionMatrix(); v.controls.update();
      return [T.x, T.y, T.z, r, off.y];
    }, deg, k).then(r => console.log('CAM', nm, JSON.stringify(r.map(x => +x.toFixed(2)))));
    await new Promise(r => setTimeout(r, 700));
    await pg.screenshot({ path: path.join(ROOT, '_checks', nm + '.png') });
    console.log('SHOT', nm);
  }
  await b.close(); server.close();
})();
