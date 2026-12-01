const puppeteer = require('puppeteer-core');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = process.cwd(); const PORT = 9696;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm', '.json': 'application/json', '.png': 'image/png' };
const srv = http.createServer((q, r) => { let u = decodeURIComponent(q.url.split('?')[0]); if (u === '/') u = '/index.html';
  fs.readFile(path.join(ROOT, u), (e, d) => { if (e) { r.writeHead(404); return r.end('nf'); } r.writeHead(200, { 'Content-Type': MIME[path.extname(u)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); r.end(d); }); });
const OUT = 'tools/qa/_scratch/round141';
(async () => {
  await new Promise(r => srv.listen(PORT, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox', '--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
  const pg = await b.newPage();
  await pg.setViewport({ width: 900, height: 700, deviceScaleFactor: 1 });
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 2500));
  await pg.evaluate(() => {
    const v = window.__twin, vp = window.__vision, fa = v.flowAction;
    vp._nRender = 0;
    const orig = vp.render.bind(vp);
    vp.render = (r) => { vp._nRender++; return orig(r); };
    fa.trigger();
    for (let i = 0; i < 40000; i++) { const st = fa.state(); if (st.stage === 0 && st.seg === 9 && st.local > 0.4) break; fa.update(1 / 60); }
    vp.update(0.016);
  });
  await new Promise(r => setTimeout(r, 700));
  const r = await pg.evaluate(() => {
    const vp = window.__vision, v = window.__twin;
    const cv = v.renderer.domElement;
    return {
      live: vp._live, mode: vp.mode, nRender: vp._nRender,
      rect: vp._rect,
      cvSize: [cv.width, cv.height], cvCss: [cv.clientWidth, cv.clientHeight],
      pr: v.renderer.getPixelRatio(),
      viewport: v.renderer.getViewport(new window.__THREE.Vector4()).toArray(),
      scissorTest: v.renderer.getScissorTest(),
      stageRect: (() => { const s = v.stage.getBoundingClientRect(); return [s.left, s.top, s.width, s.height]; })(),
      cvRect: (() => { const s = cv.getBoundingClientRect(); return [s.left, s.top, s.width, s.height]; })()
    };
  });
  console.log(JSON.stringify(r, null, 1));
  await pg.screenshot({ path: path.join(ROOT, OUT, 'dbg_full_page.png') });
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
