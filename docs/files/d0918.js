// 压紧瞬间的多机位取景（挑最佳交付视角）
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
  await new Promise(r => server.listen(9255, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 900000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1400, height: 900 });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('http://127.0.0.1:9255/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1200);

  await pg.evaluate(() => {
    const v = window.__twin, fa = v.flowAction;
    fa.reset(); fa.trigger();
    let g = 0;
    while (fa.active && g < 40000) {
      if (fa.stage === 4 && fa.seg === 7 && (fa.t / (fa.state().segDur || 1)) >= 0.5) break;
      fa.update(0.02); g++;
    }
    fa.active = false;
  });

  const cams = [
    ['a', [0.98, 2.10, 0.40], [0.533, 2.038, -0.122], 18],
    ['b', [0.60, 2.16, 0.50], [0.533, 2.040, -0.122], 18],
    ['c', [0.533, 2.12, 0.56], [0.533, 2.042, -0.122], 19],
    ['d', [1.30, 2.26, 0.46], [0.533, 2.040, -0.122], 20],
    ['e', [0.80, 2.46, 0.34], [0.533, 2.040, -0.122], 20],
  ];
  for (const [k, cp, ct, fv] of cams) {
    await pg.evaluate((cp, ct, fv) => {
      const v = window.__twin, c = v.camera;
      v.setAutoRotate(false); v.setAnimationPlaying(false);
      document.querySelectorAll('.overlay').forEach(e => e.remove());
      c.fov = fv; c.updateProjectionMatrix(); c.position.set(cp[0], cp[1], cp[2]);
      v.controls.minDistance = 0.01; v.controls.maxDistance = 300;
      v.controls.target.set(ct[0], ct[1], ct[2]); v.controls.update();
      c.lookAt(ct[0], ct[1], ct[2]); c.updateMatrixWorld(true);
    }, cp, ct, fv);
    await wait(420);
    await pg.screenshot({ path: path.join(ROOT, '_checks/p5cam_' + k + '.png') });
  }
  console.log('pageerror: ' + (errs.length ? errs.join(' | ') : '无'));
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
