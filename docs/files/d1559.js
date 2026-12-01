/**
 * 第 130 轮：把世界坐标点投到画布像素（实时机位）。
 *   node tools/qa/proj_pt130.js X,Y,Z X,Y,Z ...
 */
const puppeteer = require('puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');
const ROOT = process.cwd();
const PORT = 9554;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.hdr': 'application/octet-stream' };
const srv = http.createServer((q, r) => {
  let u = decodeURIComponent(q.url.split('?')[0]); if (u === '/') u = '/index.html';
  fs.readFile(path.join(ROOT, u), (e, d) => {
    if (e) { r.writeHead(404); return r.end('nf'); }
    r.writeHead(200, { 'Content-Type': MIME[path.extname(u)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    r.end(d);
  });
});
(async () => {
  const pts = process.argv.slice(2).map(s => s.split(',').map(Number));
  await new Promise(r => srv.listen(PORT, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new',
    args: ['--no-sandbox', '--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'],
  });
  const pg = await b.newPage();
  await pg.setViewport({ width: 1600, height: 1200 });
  await pg.goto(`http://127.0.0.1:${PORT}/index.html?v=${Date.now()}`, { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 1500));
  const res = await pg.evaluate((pts) => {
    const T = window.__THREE, v = window.__twin;
    v.setAutoRotate(false);
    const r2 = v.renderer.domElement.getBoundingClientRect();
    const out = [];
    for (const p of pts) {
      const pr = new T.Vector3(p[0], p[1], p[2]).project(v.camera);
      out.push({ p, px: Math.round((pr.x * 0.5 + 0.5) * r2.width), py: Math.round((-pr.y * 0.5 + 0.5) * r2.height) });
    }
    return { out, rect: [r2.width, r2.height] };
  }, pts);
  console.log('canvas', res.rect.join('x'));
  for (const r of res.out) console.log(r.p.join(','), '->', r.px + ',' + r.py);
  await b.close(); srv.close();
})();
