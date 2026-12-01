// 第 109 轮：带标签的常规视角（核对「末端放置台」标签落点）
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.stl': 'model/stl', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d);
  });
});
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  await new Promise(r => server.listen(9398, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 600000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1280, height: 860 });
  await pg.goto('http://127.0.0.1:9398/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await wait(900);
  await pg.evaluate(() => { const v = window.__twin; v.setAnimationPlaying(false); v.setAutoRotate(false); });
  const shots = [['t109_live', [0.42, 0.30, 0.86], [-0.46, 2.00, 0.86], 1.9, 0.55]];
  for (const [nm, d, t, dist, half] of shots) {
    await pg.evaluate((dir, tgt, dd, hh) => {
      const v = window.__twin, c = v.camera, TH = window.__THREE;
      const tg = new TH.Vector3(tgt[0], tgt[1], tgt[2]);
      c.position.copy(new TH.Vector3(dir[0], dir[1], dir[2]).normalize().multiplyScalar(dd).add(tg));
      c.up.set(0, 1, 0); c.lookAt(tg);
      c.fov = 2 * Math.atan(hh / dd) * 180 / Math.PI; c.updateProjectionMatrix();
      v.controls.target.copy(tg); v.controls.update(); v.renderer.render(v.scene, c);
    }, d, t, dist, half);
    await wait(400);
    await pg.screenshot({ path: path.join(ROOT, '_checks', nm + '.png') });
    console.log('shot', nm);
  }
  await b.close(); server.close();
})();
