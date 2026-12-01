/** 第 141 轮：只截投影面板本体（高倍），看排版 / 画中画对齐 */
const puppeteer = require('puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');
const ROOT = process.cwd();
const PORT = 9693;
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
  await pg.setViewport({ width: 1280, height: 800, deviceScaleFactor: 3 });
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 2500));

  const clipOf = async () => pg.evaluate(() => {
    const r = document.getElementById('vision-panel').getBoundingClientRect();
    return { x: Math.floor(r.x) - 4, y: Math.floor(r.y) - 4, width: Math.ceil(r.width) + 8, height: Math.ceil(r.height) + 8 };
  });
  const shot = async (name) => {
    await pg.screenshot({ path: path.join(ROOT, OUT, name), clip: await clipOf() });
    console.log('shot', name);
  };

  await shot('vp_idle.png');

  await pg.evaluate(() => {
    const fa = window.__twin.flowAction;
    fa.__raw = fa.update.bind(fa);
    fa.__frozen = false;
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
    await new Promise(r => setTimeout(r, 300));
  };

  await goTo(0, 9, 0.40); await shot('vp_scan1.png');
  await goTo(0, 9, 0.80); await shot('vp_scan1b.png');

  /* 出窗口 → 判定 */
  await pg.evaluate(() => {
    const fa = window.__twin.flowAction;
    window.__freeze(false);
    for (let i = 0; i < 600; i++) { fa.__raw(1 / 60); const st = fa.state(); if (st.stage === 0 && st.seg === 10) break; }
    fa.__raw(0.001); window.__freeze(true);
  });
  await new Promise(r => setTimeout(r, 200));
  await shot('vp_ok.png');

  await goTo(3, 8, 0.5); await shot('vp_scan4.png');
  await goTo(9, 3, 0.55); await shot('vp_scan10.png');

  /* NG 态演示 */
  await pg.evaluate(() => window.__vision.demoNG());
  await new Promise(r => setTimeout(r, 200));
  await shot('vp_ng.png');

  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
