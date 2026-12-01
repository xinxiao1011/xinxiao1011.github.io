/**
 * 第 130 轮：隐藏指定件名后，在同一机位截取画布指定区域（判断一套工装到底由谁组成）。
 *   node tools/qa/hide130.js OUT.png "REGEX" X0 Y0 X1 Y1
 *   加 --batches 表示隐藏合批网格；加 --invert 表示只显示匹配件。
 */
const puppeteer = require('puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');
const ROOT = process.cwd();
const OUTDIR = path.join(__dirname, '_scratch', 'round130');
const PORT = 9552;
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
  const a = process.argv.slice(2);
  const flags = a.filter(s => s.startsWith('--'));
  const [out, pat, x0, y0, x1, y1] = a.filter(s => !s.startsWith('--'));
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
  const rect = await pg.evaluate((pat, hideBatch, invert) => {
    const v = window.__twin;
    v.setAutoRotate(false);
    v.labelLayer.style.display = 'none';
    const re = new RegExp(pat);
    if (invert) {
      v.scene.traverse(o => { if (o.isMesh) o.visible = re.test(o.name || ''); });
    } else {
      v.scene.traverse(o => { if (o.isMesh && re.test(o.name || '')) o.visible = false; });
      if (hideBatch) v.scene.traverse(o => { if (o.isMesh && /^BATCH_/.test(o.name || '')) o.visible = false; });
    }
    const r2 = v.renderer.domElement.getBoundingClientRect();
    return [Math.round(r2.left), Math.round(r2.top), Math.round(r2.width), Math.round(r2.height)];
  }, pat, flags.includes('--batches'), flags.includes('--invert'));
  await new Promise(r => setTimeout(r, 300));
  const full = flags.includes('--full');
  await pg.screenshot(full
    ? { path: path.join(OUTDIR, out), clip: { x: rect[0], y: rect[1], width: rect[2], height: rect[3] } }
    : { path: path.join(OUTDIR, out), clip: { x: rect[0] + Number(x0), y: rect[1] + Number(y0), width: Number(x1) - Number(x0), height: Number(y1) - Number(y0) } });
  console.log('ok', out);
  await b.close(); srv.close();
})();
