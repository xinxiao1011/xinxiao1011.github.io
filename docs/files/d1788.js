// 拍「下料机械手」周边环境（关闭标签），用于确定原位装配的基准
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
const TAG = process.argv[2] || 'env';
(async () => {
  await new Promise(r => server.listen(9343, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 900000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 900 });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('http://127.0.0.1:9343/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1600);
  await pg.evaluate(() => { window.__twin.toggleLabels(false); });
  const T = [1.10, 1.95, 2.20];
  const views = [
    ['wide', [1.95, 2.55, 1.55], T, 40],
    ['base', [1.20, 1.80, 1.90], [0.95, 1.72, 2.18], 34],
    ['grip', [1.45, 2.05, 1.55], [1.30, 2.10, 2.16], 30],
    ['side', [0.55, 2.10, 2.60], T, 36],
  ];
  for (const [n, pos, tgt, fov] of views) {
    await pg.evaluate(([p2, t2, f2]) => {
      const v = window.__twin;
      v.camera.fov = f2; v.camera.updateProjectionMatrix();
      v.controls.target.set(t2[0], t2[1], t2[2]);
      v.camera.position.set(p2[0], p2[1], p2[2]);
      v.camera.lookAt(v.controls.target); v.controls.update();
    }, [pos, tgt, fov]);
    await wait(300);
    await pg.screenshot({ path: path.join(ROOT, `_checks/${TAG}_${n}.png`) });
    console.log('  shot', `${TAG}_${n}`);
  }
  console.log('pageerror:', errs.length ? errs.join('\n') : '无');
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
