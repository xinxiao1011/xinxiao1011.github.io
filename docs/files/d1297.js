const puppeteer = require('puppeteer-core');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = process.cwd(); const PORT = 9699;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm', '.json': 'application/json', '.png': 'image/png' };
const srv = http.createServer((q, r) => { let u = decodeURIComponent(q.url.split('?')[0]); if (u === '/') u = '/index.html';
  fs.readFile(path.join(ROOT, u), (e, d) => { if (e) { r.writeHead(404); return r.end('nf'); } r.writeHead(200, { 'Content-Type': MIME[path.extname(u)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); r.end(d); }); });
(async () => {
  await new Promise(r => srv.listen(PORT, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox', '--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
  const pg = await b.newPage();
  await pg.setViewport({ width: 900, height: 700 });
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 2200));
  const out = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE;
    const rc = new T.Raycaster();
    const shoot = (ox, oz, fromY, label) => {
      rc.set(new T.Vector3(ox, fromY, oz), new T.Vector3(0, -1, 0));
      rc.far = 1.0;
      const hits = rc.intersectObject(v.scene, true).filter(h => h.object.visible);
      return { label, hits: hits.slice(0, 6).map(h => ({ y: +(h.point.y).toFixed(4), name: h.object.name || '(batch)', bat: !!h.object.userData.isBatch })) };
    };
    return [
      shoot(0.0119, 2.177, 2.60, 'CAM-2 正下方'),
      shoot(0.916, 0.760, 2.60, 'CAM-1 正下方'),
      shoot(1.046, 0.760, 2.60, 'CAM-1 镜头轴'),
    ];
  });
  console.log(JSON.stringify(out, null, 1));
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
