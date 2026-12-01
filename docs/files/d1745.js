/** 第 141 轮：视觉识别投影面板 —— 五个状态实拍 + 扫描期帧率 */
const puppeteer = require('puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');
const ROOT = process.cwd();
const PORT = 9692;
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
  pg.on('pageerror', e => errs.push(String(e).slice(0, 300)));
  pg.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text().slice(0, 200)); });
  await pg.setViewport({ width: 1280, height: 800, deviceScaleFactor: 2 });
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 2500));

  const shot = async (name) => {
    await pg.screenshot({ path: path.join(ROOT, OUT, name) });
    console.log('shot', name);
  };

  /* 待机 */
  await shot('v141_idle.png');

  /* 冻结/解冻 + 快进 */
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
    await new Promise(r => setTimeout(r, 260));
  };

  const state = async () => pg.evaluate(() => {
    const st = window.__twin.flowAction.state();
    const vp = window.__vision;
    return {
      stage: st.stage, seg: st.seg, local: +st.local.toFixed(3),
      mode: vp.mode, live: vp._live, cam: vp.camKey,
      verdict: vp.verdict ? vp.verdict.ok + '/' + vp.verdict.msg : null,
      rect: vp._rect ? { x: Math.round(vp._rect.x), y: Math.round(vp._rect.y), w: Math.round(vp._rect.w), h: Math.round(vp._rect.h) } : null,
      fps: document.getElementById('hud-fps').textContent
    };
  });

  /* 流程一 seg9 扫描中 */
  await goTo(0, 9, 0.45);
  console.log('flow1 seg9', JSON.stringify(await state()));
  await shot('v141_scan1.png');

  /* 扫描结束 → 判定停留 */
  await pg.evaluate(() => {
    const fa = window.__twin.flowAction;
    window.__freeze(false);
    for (let i = 0; i < 600; i++) { fa.__raw(1 / 60); const st = fa.state(); if (st.stage === 0 && st.seg === 10) break; }
    fa.__raw(0.001);
    window.__freeze(true);
  });
  await new Promise(r => setTimeout(r, 200));
  console.log('after scan', JSON.stringify(await state()));
  await shot('v141_ok.png');

  /* 流程四 seg8（扫描散热器） */
  await goTo(3, 8, 0.5);
  console.log('flow4 seg8', JSON.stringify(await state()));
  await shot('v141_scan4.png');

  /* 流程十 seg3（CAM-2 扫成品盒） */
  await goTo(9, 3, 0.55);
  console.log('flow10 seg3', JSON.stringify(await state()));
  await shot('v141_scan10.png');

  /* 手动预览 CAM-2 */
  await pg.evaluate(() => { window.__vision.preview('CAM-2'); });
  await new Promise(r => setTimeout(r, 900));
  console.log('preview', JSON.stringify(await state()));
  await shot('v141_preview.png');
  await pg.evaluate(() => { window.__vision.preview(null); });

  console.log('ERR', JSON.stringify(errs));
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
