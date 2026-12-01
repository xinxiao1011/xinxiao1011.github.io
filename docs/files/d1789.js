// 流程五交付图（压紧两帧重拍，构图更紧但仍能看到吸嘴与件）
const puppeteer = require('puppeteer-core'), http = require('http'), path = require('path'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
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
  await new Promise(r => server.listen(9263, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 900000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1400, height: 900 });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('http://127.0.0.1:9263/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1200);

  const jump = async (seg, frac) => pg.evaluate((seg, frac) => {
    const v = window.__twin, fa = v.flowAction;
    if (fa.active) fa.stop();
    fa.reset(); fa.trigger();
    let g = 0;
    while (fa.active && g < 40000) {
      if (fa.stage === 4 && fa.seg === seg && (fa.t / (fa.state().segDur || 1)) >= frac) break;
      fa.update(0.02); g++;
    }
    fa.active = false;
    return { seg: fa.seg, k: +fa.bondPress.toFixed(2), heatY: +fa.heat.position.y.toFixed(4) };
  }, seg, frac);

  const setCam = async (cp, ct, fv) => pg.evaluate((cp, ct, fv) => {
    const v = window.__twin, c = v.camera;
    v.setAutoRotate(false); v.setAnimationPlaying(false);
    document.querySelectorAll('.overlay').forEach(e => e.remove());
    c.fov = fv; c.updateProjectionMatrix(); c.position.set(cp[0], cp[1], cp[2]);
    v.controls.minDistance = 0.01; v.controls.maxDistance = 300;
    v.controls.target.set(ct[0], ct[1], ct[2]); v.controls.update();
    c.lookAt(ct[0], ct[1], ct[2]); c.updateMatrixWorld(true);
  }, cp, ct, fv);

  const shots = [
    ['_f5_03_touch.png', 6, 0.55, [1.24, 2.44, 0.56], [0.533, 2.055, -0.122], 24],
    ['_f5_04_press.png', 7, 0.60, [1.14, 2.36, 0.48], [0.533, 2.045, -0.122], 22],
  ];
  for (const [n, sg, fr, cp, ct, fv] of shots) {
    const s = await jump(sg, fr);
    await setCam(cp, ct, fv);
    await wait(430);
    await pg.screenshot({ path: path.join(ROOT, '_checks/' + n) });
    console.log(n + ' ' + JSON.stringify(s));
  }
  console.log('pageerror: ' + (errs.length ? errs.join(' | ') : '无'));
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
