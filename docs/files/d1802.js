// 出图：新夹爪（整组平躺，装在工装16 位置）
const puppeteer = require('puppeteer-core'), http = require('http'), path = require('path'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const OUT = path.join(ROOT, '_checks');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d);
  });
});
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  await new Promise(r => server.listen(9334, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 900000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 900 });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('http://127.0.0.1:9334/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1800);

  const cam = async (pos, tgt, fov) => {
    await pg.evaluate((p, t, f) => {
      const v = window.__twin, c = v.camera;
      c.fov = f; c.updateProjectionMatrix();
      c.position.set(p[0], p[1], p[2]);
      v.controls.target.set(t[0], t[1], t[2]); v.controls.update();
      c.lookAt(t[0], t[1], t[2]); c.updateMatrixWorld(true);
    }, pos, tgt, fov);
    await wait(480);
  };
  const shot = async n => { await pg.screenshot({ path: path.join(OUT, n + '.png') }); console.log('  ' + n); };

  /* 夹爪实体范围（世界 m）：x 1.3295~1.5087 / y 2.0433~2.2645 / z 2.0631~2.2635
   * 滑台在此之上一直到 y 2.5414。取景中心取夹爪体心，机位一律退到 0.7~0.9 m 外，
   * 否则 fov 34 下爪指外侧面会糊满整幅画面（上一版 plusX / top / below 就是这样废掉的）。 */
  const T = [1.419, 2.155, 2.163];
  await cam([1.419, 2.155, 1.40], T, 30);           await shot('ng_front');
  await cam([1.86, 2.46, 1.62], T, 30);             await shot('ng_iso');
  await cam([2.22, 2.155, 2.163], T, 30);           await shot('ng_plusX');
  await cam([0.62, 2.155, 2.163], T, 30);           await shot('ng_minusX');
  await cam([1.419, 3.10, 2.36], T, 30);            await shot('ng_top');
  await cam([1.419, 1.62, 1.86], T, 34);            await shot('ng_below');
  // 层叠特写：从 -X 略微仰视，看「滑台 → 转接板 → 气缸 → 导轨板 → 爪指」是否层间咬合
  await cam([0.86, 2.06, 1.86], [1.419, 2.13, 2.16], 30); await shot('ng_stack');
  // 整机
  const A = [1.15, 2.20, 2.15];
  await cam([1.15 + 0.55, 2.20 + 0.42, 2.15 - 1.05], A, 36); await shot('ng_machine');
  await cam([1.55 + 0.30, 2.30 + 0.55, 2.15 - 1.20], A, 38); await shot('ng_machine2');
  await pg.evaluate(() => { window.__twin.resetView && window.__twin.resetView(); });
  await wait(900);                                  await shot('ng_scene');

  console.log('pageerror: ' + (errs.length ? errs.join(' | ') : '无'));
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
