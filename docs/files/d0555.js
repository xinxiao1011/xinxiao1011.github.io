// 默认视角下气缸可见性 + 多角度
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
  await new Promise(r => server.listen(9270, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 600000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1400, height: 900 });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('http://127.0.0.1:9270/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1400);

  // 默认视角（不动相机）——只把标签层留着，看气缸在整场里能不能被看到
  await pg.screenshot({ path: path.join(ROOT, '_checks/c72_default.png') });
  console.log('shot default');

  // 默认视角 + 气缸高亮（临时染色，判断可见像素）
  const px = await pg.evaluate(() => {
    const v = window.__twin, fa = v.flowAction;
    if (!fa.cyl) return null;
    const T = window.__THREE;
    const mats = [];
    fa.cyl.traverse(o => { if (o.isMesh) { o.userData._m = o.material; o.material = new T.MeshBasicMaterial({ color: 0xffe000 }); mats.push(o); } });
    return mats.length;
  });
  await wait(300);
  await pg.screenshot({ path: path.join(ROOT, '_checks/c72_hl.png') });
  console.log('highlighted meshes=' + px);

  const shots = [
    ['c72_fl.png', [0.34, 2.42, 0.86], [0.907, 2.06, -0.22], 30],
    ['c72_bl.png', [0.36, 2.34, -1.10], [0.907, 2.05, -0.26], 30],
    ['c72_br.png', [1.62, 2.30, -1.06], [0.907, 2.05, -0.26], 30],
  ];
  for (const [n, cp, ct, fv] of shots) {
    await pg.evaluate((cp, ct, fv) => {
      const v = window.__twin, c = v.camera;
      v.setAutoRotate(false); v.setAnimationPlaying(false);
      c.fov = fv; c.updateProjectionMatrix(); c.position.set(cp[0], cp[1], cp[2]);
      v.controls.minDistance = 0.01; v.controls.maxDistance = 300;
      v.controls.target.set(ct[0], ct[1], ct[2]); v.controls.update();
      c.lookAt(ct[0], ct[1], ct[2]); c.updateMatrixWorld(true);
    }, cp, ct, fv);
    await wait(450);
    await pg.screenshot({ path: path.join(ROOT, '_checks/' + n) });
    console.log('shot ' + n);
  }
  console.log('pageerror: ' + (errs.length ? errs.join(' | ') : '无'));
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
