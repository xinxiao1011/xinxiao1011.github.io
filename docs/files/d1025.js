const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
(async () => {
  await new Promise(r => server.listen(9146, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 900 });
  await pg.goto('http://127.0.0.1:9146/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  const out = await pg.evaluate(async () => {
    const THREE = await import('/lib/three.module.min.js');
    const v = window.__twin; v.scene.updateMatrixWorld(true);
    const mm = 1 / 0.00238555;
    const rows = [];
    for (const m of v.meshes) {
      if (!m.geometry) continue;
      const bb = new THREE.Box3().setFromObject(m), c = bb.getCenter(new THREE.Vector3()), s = bb.getSize(new THREE.Vector3());
      if (c.x > 0.75 && c.x < 1.45 && c.z > 1.7 && c.z < 2.5 && bb.min.y > 1.9 && bb.min.y < 2.35) {
        rows.push({ n: m.name, c: [c.x, c.y, c.z].map(n => +n.toFixed(3)), y0: +bb.min.y.toFixed(3), y1: +bb.max.y.toFixed(3), mm: [s.x * mm, s.y * mm, s.z * mm].map(n => +n.toFixed(0)) });
      }
    }
    return rows.sort((a, b) => a.y0 - b.y0);
  });
  for (const r of out) console.log(r.n, 'c=', r.c, 'y', r.y0, '~', r.y1, 'mm=', r.mm);
  await b.close(); server.close();
})();
