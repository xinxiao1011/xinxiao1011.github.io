const puppeteer = require('puppeteer-core');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = process.cwd(); const PORT = 9695;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm', '.json': 'application/json', '.png': 'image/png' };
const srv = http.createServer((q, r) => { let u = decodeURIComponent(q.url.split('?')[0]); if (u === '/') u = '/index.html';
  fs.readFile(path.join(ROOT, u), (e, d) => { if (e) { r.writeHead(404); return r.end('nf'); } r.writeHead(200, { 'Content-Type': MIME[path.extname(u)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); r.end(d); }); });
(async () => {
  await new Promise(r => srv.listen(PORT, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox'] });
  const pg = await b.newPage();
  await pg.setViewport({ width: 900, height: 700 });
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 2000));
  const r = await pg.evaluate(async () => {
    const fa = window.__twin.flowAction, vp = window.__vision;
    fa.trigger();
    for (let i = 0; i < 40000; i++) { const st = fa.state(); if (st.stage === 0 && st.seg === 9 && st.local > 0.4) break; fa.update(1 / 60); }
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    const el = document.getElementById('vision-panel');
    const idle = document.querySelector('.vp-idle');
    return {
      cls: el.className,
      mode: vp.mode,
      idleDisplay: getComputedStyle(idle).display,
      viewBg: getComputedStyle(document.querySelector('.vp-view')).backgroundColor,
      rules: Array.from(document.styleSheets).reduce((n, s) => n + (() => { try { return s.cssRules.length; } catch (e) { return 0; } })(), 0)
    };
  });
  console.log(JSON.stringify(r));
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
