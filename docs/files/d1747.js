/** 第 141 轮：整屏实拍（带界面）—— 待机 / 识别中 / 识别成功 / 识别失败 / CAM-2 */
const puppeteer = require('puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');
const ROOT = process.cwd();
const PORT = 9702;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg' };
const srv = http.createServer((q, r) => {
  let u = decodeURIComponent(q.url.split('?')[0]); if (u === '/') u = '/index.html';
  fs.readFile(path.join(ROOT, u), (e, d) => {
    if (e) { r.writeHead(404); return r.end('nf'); }
    r.writeHead(200, { 'Content-Type': MIME[path.extname(u)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); r.end(d);
  });
});
const OUT = 'tools/qa/_scratch/round141';

(async () => {
  fs.mkdirSync(path.join(ROOT, OUT), { recursive: true });
  await new Promise(r => srv.listen(PORT, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox', '--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
  const pg = await b.newPage();
  const errs = [];
  pg.on('pageerror', e => errs.push(String(e).slice(0, 240)));
  pg.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text().slice(0, 200)); });
  await pg.setViewport({ width: 1280, height: 800, deviceScaleFactor: 2 });
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 2600));

  const shot = async (n) => { await pg.screenshot({ path: path.join(ROOT, OUT, n) }); console.log('shot', n); };

  await shot('f141_ui_idle.png');

  await pg.evaluate(() => {
    const fa = window.__twin.flowAction;
    fa.__raw = fa.update.bind(fa); fa.__frozen = false;
    fa.update = (dt) => { if (!fa.__frozen) fa.__raw(dt); };
    window.__freeze = (on) => { fa.__frozen = !!on; };
    fa.trigger();
  });
  const goTo = async (stage, seg, lo) => {
    await pg.evaluate((stage, seg, lo) => {
      window.__freeze(false);
      const fa = window.__twin.flowAction;
      let n = 0;
      while (n++ < 40000) {
        if (fa.stage === stage && fa.seg === seg && (fa.state().local || 0) >= lo) return;
        fa.__raw(1 / 60);
        if (!fa.active) return;
      }
    }, stage, seg, lo);
    await pg.evaluate(() => window.__freeze(true));
    await new Promise(r => setTimeout(r, 320));
  };

  await goTo(0, 9, 0.55); await shot('f141_ui_scan.png');
  await pg.evaluate(() => { const fa = window.__twin.flowAction; window.__freeze(false); for (let i = 0; i < 600; i++) { fa.__raw(1 / 60); const st = fa.state(); if (st.stage === 0 && st.seg === 10) break; } fa.__raw(0.001); window.__freeze(true); });
  await new Promise(r => setTimeout(r, 220));
  await shot('f141_ui_ok.png');

  await goTo(3, 8, 0.55); await shot('f141_ui_heat.png');
  await goTo(9, 3, 0.6); await shot('f141_ui_cam2.png');

  await pg.evaluate(() => window.__vision.demoNG());
  await new Promise(r => setTimeout(r, 260));
  await shot('f141_ui_ng.png');

  console.log('ERR', JSON.stringify(errs));
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
