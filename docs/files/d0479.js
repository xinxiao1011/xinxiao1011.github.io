const puppeteer = require('puppeteer-core');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = process.cwd(); const PORT = 9704;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm', '.json': 'application/json', '.png': 'image/png' };
const srv = http.createServer((q, r) => { let u = decodeURIComponent(q.url.split('?')[0]); if (u === '/') u = '/index.html';
  fs.readFile(path.join(ROOT, u), (e, d) => { if (e) { r.writeHead(404); return r.end('nf'); } r.writeHead(200, { 'Content-Type': MIME[path.extname(u)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); r.end(d); }); });
const OUT = 'tools/qa/_scratch/round141';
(async () => {
  await new Promise(r => srv.listen(PORT, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox', '--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
  const pg = await b.newPage();
  const errs = []; pg.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  await pg.setViewport({ width: 1280, height: 800, deviceScaleFactor: 1 });
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 2200));

  const probe = () => pg.evaluate(() => {
    const st = window.__twin.stage.getBoundingClientRect();
    const vr = document.getElementById('vision-panel').getBoundingClientRect();
    const ci = document.getElementById('card-info').getBoundingClientRect();
    const vp = window.__vision;
    return {
      stageW: Math.round(st.width), stageH: Math.round(st.height),
      panelRightGap: Math.round(st.right - vr.right), panelTopGap: Math.round(vr.top - st.top),
      rect: vp._rect ? [Math.round(vp._rect.x), Math.round(vp._rect.y), Math.round(vp._rect.w), Math.round(vp._rect.h)] : null,
      canvas: [window.__twin.renderer.domElement.clientWidth, window.__twin.renderer.domElement.clientHeight],
      cardTop: Math.round(ci.top - st.top), cardVisible: ci.height > 0
    };
  });
  console.log('1280x800', JSON.stringify(await probe()));

  /* 让部件信息卡显示出来，看它是否让到面板下方 */
  await pg.evaluate(() => { document.getElementById('card-info').classList.add('show'); });
  await new Promise(r => setTimeout(r, 200));
  console.log('卡片显示', JSON.stringify(await probe()));

  await pg.setViewport({ width: 1600, height: 900, deviceScaleFactor: 1 });
  await new Promise(r => setTimeout(r, 700));
  console.log('1600x900', JSON.stringify(await probe()));

  await pg.setViewport({ width: 1100, height: 720, deviceScaleFactor: 1 });
  await new Promise(r => setTimeout(r, 700));
  console.log('1100x720', JSON.stringify(await probe()));

  await pg.evaluate(() => {
    const fa = window.__twin.flowAction;
    fa.trigger();
    for (let i = 0; i < 40000; i++) { const st = fa.state(); if (st.stage === 0 && st.seg === 9 && st.local > 0.6) break; fa.update(1 / 60); }
  });
  await new Promise(r => setTimeout(r, 500));
  await pg.screenshot({ path: path.join(OUT, 'f141_small.png') });
  console.log('ERR', JSON.stringify(errs));
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
