// 默认视角下把世界坐标投影成页面像素坐标，便于从整页截图里裁出部件
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
(async () => {
  await new Promise(r => server.listen(9137, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1600, height: 1000 });
  await pg.goto('http://127.0.0.1:9137/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 1200));
  const out = await pg.evaluate(async () => {
    const THREE = await import('/lib/three.module.min.js');
    const v = window.__twin; v.setAutoRotate(false);
    const rc = v.renderer.domElement.getBoundingClientRect();
    const p = (x, y, z) => { const q = new THREE.Vector3(x, y, z).project(v.camera); return [Math.round(rc.left + (q.x + 1) / 2 * rc.width), Math.round(rc.top + (1 - q.y) / 2 * rc.height)]; };
    return {
      rect: [rc.left, rc.top, rc.width, rc.height].map(Math.round),
      cam: [v.camera.position.x, v.camera.position.y, v.camera.position.z].map(n => +n.toFixed(3)),
      tgt: [v.controls.target.x, v.controls.target.y, v.controls.target.z].map(n => +n.toFixed(3)),
      wrist: p(-0.2669, 2.9866, 0.3731),
      unload: p(1.1585, 2.1153, 2.0518),
      unloadTop: p(1.1585, 2.70, 2.0518),
      unloadBot: p(1.1585, 1.95, 2.0518),
      clamp: p(0.9, 2.4, 0.9),
    };
  });
  console.log(JSON.stringify(out));
  await pg.screenshot({ path: path.join(ROOT, '_proj_page.png') });
  await b.close(); server.close();
})();
