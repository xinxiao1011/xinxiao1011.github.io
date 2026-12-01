const puppeteer = require('puppeteer-core');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = process.cwd(); const PORT = 9748;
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
    const v = window.__twin, T = window.__THREE, a = v.flowAction;
    const REG = new T.Box3(new T.Vector3(0.93, 2.42, 0.52), new T.Vector3(1.34, 3.16, 1.04));
    const parts = [];
    v.root.traverse(o => { if (o.isMesh && /^IRB_/.test(o.name || '')) parts.push({ mesh: o, bb: new T.Box3() }); });

    const log = [];
    a.trigger();
    for (let f = 1; f <= 2400; f++) {
      a.update(1 / 60);
      v.scene.updateMatrixWorld(true);
      if (f === 2053) {
        for (const P of parts) {
          P.bb.setFromObject(P.mesh);
          log.push(`${P.mesh.name} hit=${P.bb.intersectsBox(REG)} bb=${JSON.stringify([P.bb.min.toArray().map(x => +x.toFixed(2)), P.bb.max.toArray().map(x => +x.toFixed(2))])}`);
        }
      }
    }
    return log;
  });
  out.forEach(l => console.log(l));
  await b.close(); srv.close();
})();
