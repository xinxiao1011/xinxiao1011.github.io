const puppeteer = require('puppeteer-core');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = process.cwd(); const PORT = 9691;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm', '.json': 'application/json', '.png': 'image/png' };
const srv = http.createServer((q, r) => { let u = decodeURIComponent(q.url.split('?')[0]); if (u === '/') u = '/index.html';
  fs.readFile(path.join(ROOT, u), (e, d) => { if (e) { r.writeHead(404); return r.end('nf'); } r.writeHead(200, { 'Content-Type': MIME[path.extname(u)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); r.end(d); }); });
(async () => {
  await new Promise(r => srv.listen(PORT, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox', '--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
  const pg = await b.newPage();
  await pg.setViewport({ width: 1280, height: 800 });
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 2000));
  const out = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE;
    const find = (n) => (v.root && v.root.getObjectByName(n)) || v.scene.getObjectByName(n);
    const bands = (name, y0, y1, step) => {
      const o = find(name); if (!o) return null;
      const m = new T.Matrix4(); const pts = [];
      o.updateMatrixWorld(true);
      o.traverse(x => {
        if (!x.isMesh || !x.geometry) return;
        const p = x.geometry.attributes.position; const mm = x.matrixWorld;
        const tmp = new T.Vector3();
        for (let i = 0; i < p.count; i++) { tmp.fromBufferAttribute(p, i).applyMatrix4(mm); pts.push([tmp.x, tmp.y, tmp.z]); }
      });
      const res = [];
      for (let y = y0; y < y1; y += step) {
        const s = pts.filter(p => p[1] >= y && p[1] < y + step);
        if (!s.length) { res.push({ y: +y.toFixed(2), n: 0 }); continue; }
        const xs = s.map(p => p[0]), zs = s.map(p => p[2]), ys = s.map(p => p[1]);
        res.push({ y: +y.toFixed(2), n: s.length, x: [Math.min(...xs).toFixed(3), Math.max(...xs).toFixed(3)], z: [Math.min(...zs).toFixed(3), Math.max(...zs).toFixed(3)], ymax: Math.max(...ys).toFixed(3) });
      }
      return res;
    };
    return { cam1: bands('工作台_工装67', 1.65, 3.15, 0.1), cam2: bands('工作台_工装41', 2.35, 2.55, 0.02) };
  });
  console.log(JSON.stringify(out, null, 1));
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
