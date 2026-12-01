// 找出 J1 顶部那两个来路不明的小方块：列出该区域附近所有"可见"网格
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
(async () => {
  await new Promise(r => server.listen(9173, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 600, height: 480 });
  await pg.goto('http://127.0.0.1:9173/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 600));
  const out = await pg.evaluate(() => {
    const v = window.__twin, L = [];
    const C = { x: -0.30, y: 3.15, z: 0.40 };
    v.scene.traverse(o => {
      if (!o.isMesh || !o.visible) return;
      if (!o.geometry) return;
      const BB = v.modelBox.constructor;
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      const bb = new BB().setFromObject(o);
      if (bb.isEmpty()) return;
      const c = bb.getCenter(new o.position.constructor());
      const d = Math.hypot(c.x - C.x, c.y - C.y, c.z - C.z);
      if (d > 0.30) return;
      L.push(`${d.toFixed(2)} ${(o.name || '(no name)').padEnd(24)} vis=${o.visible} c=(${c.x.toFixed(2)},${c.y.toFixed(2)},${c.z.toFixed(2)})`);
    });
    return L.sort().join('\n');
  });
  console.log(out || '(none)');
  await b.close(); server.close();
})();
