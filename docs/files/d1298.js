const puppeteer = require('puppeteer-core');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = process.cwd(); const PORT = 9700;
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
  await new Promise(r => setTimeout(r, 2000));
  const out = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE;
    const rc = new T.Raycaster(); rc.far = 0.6;
    const rows = [];
    for (const r of [0, 0.015, 0.03, 0.045, 0.06, 0.08]) {
      for (const a of [0, 45, 90, 135]) {
        const x = 0.0119 + Math.cos(a * Math.PI / 180) * r, z = 2.177 + Math.sin(a * Math.PI / 180) * r;
        rc.set(new T.Vector3(x, 2.60, z), new T.Vector3(0, -1, 0));
        const h = rc.intersectObject(v.scene, true).filter(q => q.object.visible)[0];
        rows.push({ r, a, y: h ? +h.point.y.toFixed(4) : null, n: h ? (h.object.name || 'batch') : '-' });
      }
    }
    return rows;
  });
  out.forEach(r => console.log(`r=${r.r}\ta=${r.a}\ty=${r.y}\t${r.n}`));
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
