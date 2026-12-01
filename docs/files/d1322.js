const puppeteer = require('puppeteer-core');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = process.cwd(); const PORT = 9743;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm', '.json': 'application/json', '.png': 'image/png' };
const srv = http.createServer((q, r) => { let u = decodeURIComponent(q.url.split('?')[0]); if (u === '/') u = '/index.html';
  fs.readFile(path.join(ROOT, u), (e, d) => { if (e) { r.writeHead(404); return r.end('nf'); } r.writeHead(200, { 'Content-Type': MIME[path.extname(u)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); r.end(d); }); });
(async () => {
  await new Promise(r => srv.listen(PORT, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new',
    args: ['--no-sandbox', '--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'], protocolTimeout: 600000 });
  const pg = await b.newPage();
  await pg.setViewport({ width: 900, height: 700 });
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 1500));
  const out = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE;
    v.scene.updateMatrixWorld(true);
    const rc = new T.Raycaster(); rc.far = 4;
    const down = (x, z) => {
      rc.set(new T.Vector3(x, 3.4, z), new T.Vector3(0, -1, 0));
      return rc.intersectObject(v.scene, true).filter(h => h.object.visible && h.object.isMesh)
        .map(h => ({ y: +h.point.y.toFixed(3), n: h.object.name }));
    };
    const rows = [];
    for (const [x, z] of [[1.05, 0.76], [1.02, 0.71], [1.02, 0.81], [1.10, 0.76], [1.16, 0.76], [1.05, 0.70], [1.05, 0.82]]) {
      rows.push({ x, z, hits: down(x, z).slice(0, 6) });
    }
    return rows;
  });
  out.forEach(r => {
    console.log(`(${r.x}, ${r.z})`);
    r.hits.forEach(h => console.log(`   y=${h.y}  ${h.n}`));
  });
  await b.close(); srv.close();
})();
