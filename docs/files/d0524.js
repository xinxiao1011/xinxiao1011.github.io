const puppeteer = require('puppeteer-core');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = process.cwd(); const PORT = 9703;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm', '.json': 'application/json', '.png': 'image/png' };
const srv = http.createServer((q, r) => { let u = decodeURIComponent(q.url.split('?')[0]); if (u === '/') u = '/index.html';
  fs.readFile(path.join(ROOT, u), (e, d) => { if (e) { r.writeHead(404); return r.end('nf'); } r.writeHead(200, { 'Content-Type': MIME[path.extname(u)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); r.end(d); }); });
const OUT = 'tools/qa/_scratch/round141';
(async () => {
  await new Promise(r => srv.listen(PORT, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox', '--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
  const pg = await b.newPage();
  await pg.setViewport({ width: 1280, height: 800, deviceScaleFactor: 3 });
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 2400));
  await pg.evaluate(() => {
    const fa = window.__twin.flowAction;
    fa.__raw = fa.update.bind(fa); fa.__frozen = false;
    fa.update = (dt) => { if (!fa.__frozen) fa.__raw(dt); };
    fa.trigger();
    for (let i = 0; i < 40000; i++) { const st = fa.state(); if (st.stage === 0 && st.seg === 9 && st.local > 0.5) break; fa.__raw(1 / 60); }
    fa.__frozen = true;
    window.__vision.update(0.016);
  });
  await new Promise(r => setTimeout(r, 400));
  const box = await pg.evaluate(() => {
    const t = document.querySelector('.action-toast');
    const tr = t ? t.getBoundingClientRect() : null;
    const vr = document.getElementById('vision-panel').getBoundingClientRect();
    return { toast: tr ? { l: Math.round(tr.left), r: Math.round(tr.right), t: Math.round(tr.top), b: Math.round(tr.bottom) } : null,
             panel: { l: Math.round(vr.left), r: Math.round(vr.right), t: Math.round(vr.top) },
             toastZ: t ? getComputedStyle(t).zIndex : null };
  });
  console.log(JSON.stringify(box));
  await pg.screenshot({ path: path.join(OUT, 'crop_top.png'), clip: { x: 470, y: 40, width: 340, height: 130 } });
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
