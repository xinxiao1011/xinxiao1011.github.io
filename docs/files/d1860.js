// 流程四关键节点截图
const puppeteer = require('puppeteer-core'), http = require('http'), path = require('path'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d);
  });
});
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  await new Promise(r => server.listen(9243, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 900000, args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1400, height: 900 });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('http://127.0.0.1:9243/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1400);

  // 每次拍照：复位 → 快进到指定 (stage, seg, frac) → 冻结 → 设机位
  const shots = [
    { n: '_f4_01_push.png', stage: 3, seg: 4, frac: 0.55, cam: [[1.44, 2.36, 0.34], [0.90, 2.12, -0.16], 30] },
    { n: '_f4_02_belt.png', stage: 3, seg: 7, frac: 0.55, cam: [[1.52, 2.42, 1.06], [0.95, 2.06, 0.36], 30] },
    { n: '_f4_03_scan.png', stage: 3, seg: 8, frac: 0.40, cam: [[1.58, 2.36, 1.28], [0.94, 2.06, 0.62], 28] },
    { n: '_f4_04_grab.png', stage: 3, seg: 11, frac: 0.90, cam: [[1.42, 2.30, 1.22], [0.92, 2.10, 0.72], 28] },
    { n: '_f4_05_calib.png', stage: 3, seg: 17, frac: 0.85, cam: [[0.72, 2.32, 1.24], [0.43, 2.04, 0.71], 28] },
    { n: '_f4_06_seat.png', stage: 3, seg: 24, frac: 0.10, cam: [[0.76, 2.38, 0.52], [0.53, 2.03, -0.12], 26] },
    { n: '_f4_07_done.png', stage: 3, seg: 26, frac: 1.00, cam: [[1.55, 2.62, 1.30], [0.30, 1.98, -0.10], 32] },
  ];

  for (const sh of shots) {
    await pg.evaluate((sh) => {
      const v = window.__twin, T = window.__THREE, fa = v.flowAction;
      if (fa.active) fa.stop();
      fa.reset();
      fa.trigger();
      let g = 0;
      while (fa.active && g < 20000) {
        if (fa.stage === sh.stage && fa.seg === sh.seg && (fa.t / (fa.state().segDur || 1)) >= sh.frac) break;
        fa.update(0.02); g++;
      }
      fa.active = false;                       // 冻结，防止页面 rAF 继续推进
      const cam = v.camera, c = sh.cam;
      cam.fov = c[2]; cam.updateProjectionMatrix();
      cam.position.set(c[0][0], c[0][1], c[0][2]);
      v.controls.minDistance = 0.01; v.controls.maxDistance = 300;
      v.controls.target.set(c[1][0], c[1][1], c[1][2]);
      v.controls.update(); cam.lookAt(c[1][0], c[1][1], c[1][2]);
      cam.updateMatrixWorld(true);
    }, sh);
    await wait(420);
    await pg.screenshot({ path: ROOT + '/' + sh.n });
    const s = await pg.evaluate(() => window.__twin.flowAction.state());
    console.log(`${sh.n}  stage=${s.stage} seg=${s.seg} local=${(s.local || 0).toFixed(2)}`);
  }
  console.log('pageerror: ' + (errs.length ? errs.join(' | ') : '无'));
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
