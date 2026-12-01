const puppeteer = require('puppeteer-core');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = process.cwd(); const PORT = 9736;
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
  await new Promise(r => setTimeout(r, 1800));
  const out = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE;
    v.scene.updateMatrixWorld(true);
    const rows = [];
    v.scene.traverse(o => {
      if (!o.isMesh) return;
      if (!/结构铝/.test(o.name || '')) return;
      const bb = new T.Box3().setFromObject(o);
      rows.push({ name: o.name, visible: o.visible, parent: o.parent && o.parent.name,
        cnt: o.geometry.attributes.position.count, idx: o.geometry.index ? o.geometry.index.count : null,
        bb: [bb.min.toArray().map(n => +n.toFixed(3)), bb.max.toArray().map(n => +n.toFixed(3))],
        mw: o.matrixWorld.elements.map(n => +n.toFixed(2)) });
    });
    return rows;
  });
  out.forEach(r => console.log(`${r.name} | vis=${r.visible} | parent=${r.parent} | pos.cnt=${r.cnt} idx=${r.idx}\n   bb ${JSON.stringify(r.bb)}\n   mw ${JSON.stringify(r.mw)}`));
  await b.close(); srv.close();
})();
