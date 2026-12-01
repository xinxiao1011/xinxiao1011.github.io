const puppeteer = require('puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');
const ROOT = process.cwd();
const OUT = path.join(__dirname);
const PORT = 9535;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary',
  '.wasm': 'application/wasm', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml', '.hdr': 'application/octet-stream' };
const srv = http.createServer((q, r) => {
  let u = decodeURIComponent(q.url.split('?')[0]);
  if (u === '/') u = '/index.html';
  fs.readFile(path.join(ROOT, u), (e, d) => {
    if (e) { r.writeHead(404); return r.end('nf'); }
    r.writeHead(200, { 'Content-Type': MIME[path.extname(u)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    r.end(d);
  });
});
(async () => {
  await new Promise(r => srv.listen(PORT, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new',
    args: ['--no-sandbox', '--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'],
  });
  for (const [tag, w, h] of [['stage715x1024', 715, 1024], ['stage1280x800', 1280, 800]]) {
    const pg = await b.newPage();
    await pg.setViewport({ width: w, height: h, deviceScaleFactor: 1 });
    await pg.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'load' });
    await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
    await pg.addStyleTag({ content: '#app{display:block}.stage{position:fixed;inset:0;width:100vw;height:100vh;border:0}' });
    await new Promise(r => setTimeout(r, 900));
    await pg.evaluate(() => window.__twin.resetView());
    await new Promise(r => setTimeout(r, 600));
    await pg.screenshot({ path: path.join(OUT, `after_${tag}.png`) });
    await pg.close();
  }
  await b.close();
  srv.close();
})();
