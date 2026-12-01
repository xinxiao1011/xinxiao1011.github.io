/**
 * 第 130 轮：用真实鼠标悬停读零件名（和用户在界面上看到的完全一致）。
 *   node tools/qa/hover130.js X0 Y0 X1 Y1 STEP     （画布像素）
 */
const puppeteer = require('puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');
const ROOT = process.cwd();
const PORT = 9549;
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
  const [x0, y0, x1, y1, step = 6] = process.argv.slice(2).map(Number);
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
  const rect = await pg.evaluate(() => {
    window.__twin.setAutoRotate(false);
    const r2 = window.__twin.renderer.domElement.getBoundingClientRect();
    return [Math.round(r2.left), Math.round(r2.top), Math.round(r2.width), Math.round(r2.height)];
  });
  const tally = new Map();
  for (let py = y0; py <= y1; py += step) {
    for (let px = x0; px <= x1; px += step) {
      await pg.mouse.move(rect[0] + px, rect[1] + py);
      await new Promise(r => setTimeout(r, 22));
      const nm = await pg.evaluate(() => {
        const t = window.__twin.hoverTip;
        return t && t.style.display === 'block' ? t.textContent : null;
      });
      if (!nm) continue;
      tally.set(nm, (tally.get(nm) || 0) + 1);
    }
  }
  for (const [k, n] of [...tally.entries()].sort((a, b) => b[1] - a[1])) console.log(String(n).padStart(4), k);
  await b.close(); srv.close();
})();
