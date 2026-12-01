// 默认视角下把传送带关键点投到屏幕，便于裁剪核对
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
(async () => {
  await new Promise(r => server.listen(9154, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1500, height: 940 });
  await pg.goto('http://127.0.0.1:9154/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 700));
  const out = await pg.evaluate(async () => {
    const THREE = await import('/lib/three.module.min.js');
    const v = window.__twin;
    const rc = v.renderer.domElement.getBoundingClientRect();
    const pts = {
      deckCenter: [0.914, 2.03, 0.75],
      deckFront: [0.914, 2.03, 0.10],
      chipOld: [0.91, 2.08, 0.264],
      deckFar: [0.914, 2.03, 1.55],
    };
    const res = {};
    for (const k in pts) {
      const p = new THREE.Vector3(...pts[k]).project(v.camera);
      res[k] = [Math.round(rc.left + (p.x * 0.5 + 0.5) * rc.width), Math.round(rc.top + (-p.y * 0.5 + 0.5) * rc.height)];
    }
    return res;
  });
  console.log(JSON.stringify(out));
  await pg.screenshot({ path: path.join(ROOT, '_proj_belt.png') });
  await b.close(); server.close();
})();
