// 验证：待机零位 → 启动流程 → 回位/复位 仍回到 90° 零位，且过程中无跳变
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => { let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html'; fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); }); });
(async () => {
  await new Promise(r => server.listen(9205, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1100, height: 800 });
  const errs = []; pg.on('pageerror', e => errs.push(String(e)));
  await pg.goto('http://127.0.0.1:9205/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  const snap = () => pg.evaluate(() => {
    const v = window.__twin, g = n => v.root.getObjectByName(n), d = r => +(r * 180 / Math.PI).toFixed(2);
    return { j1: d(g('RIG_J1').rotation.y), j2: d(g('RIG_J2').rotation.x), j3: d(g('RIG_J3').rotation.x), j5: d(g('RIG_J5').rotation.x), stage: v.flowAction.stage, seg: v.flowAction.seg };
  });
  console.log('idle', JSON.stringify(await snap()));
  await pg.evaluate(() => window.__twin.flowAction.trigger());
  let prev = null, maxStep = 0;
  for (let i = 0; i < 28; i++) {
    await new Promise(r => setTimeout(r, 200));
    const s = await snap();
    if (prev) maxStep = Math.max(maxStep, Math.abs(s.j2 - prev.j2), Math.abs(s.j3 - prev.j3));
    prev = s;
    if (i === 9) await pg.screenshot({ path: path.join(ROOT, '_checks/flow96_run.png') });
  }
  console.log('after 5.6s', JSON.stringify(prev), 'maxStep(deg/200ms)=', maxStep.toFixed(1));
  await pg.evaluate(() => window.__twin.flowAction.reset());
  await new Promise(r => setTimeout(r, 400));
  console.log('after reset', JSON.stringify(await snap()));
  await pg.screenshot({ path: path.join(ROOT, '_checks/flow96_reset.png') });
  console.log('errors', errs.length ? errs : 'none');
  await b.close(); server.close();
})();
