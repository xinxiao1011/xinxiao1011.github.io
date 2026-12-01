// 下料机械手：整机 + 场景内实景（交付图）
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
const OUT = path.join(ROOT, '_checks');
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  await new Promise(r => server.listen(9319, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 900000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1400, height: 900 });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('http://127.0.0.1:9319/index.html?v=' + Date.now(), { waitUntil: 'load' });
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
    await wait(500);
  };
  const shot = async n => { await pg.screenshot({ path: path.join(OUT, n + '.png') }); console.log('  ' + n); };

  const K = 0.00238555, OX = 0.908, OY = 1.6979, OZ = 2.177;
  const W = (x, y, z) => [OX + x * K, OY + y * K, OZ + z * K];

  // ① 整机全身（含立柱/悬臂/底板）
  const A = W(30, 190, 0);
  await cam([A[0] + 0.55, A[1] + 0.35, A[2] - 0.95], A, 30);   await shot('u80_assembly');
  // ② 末端正视
  const T = W(97, 96, -26);
  await cam([T[0], T[1] + 0.01, T[2] - 0.36], T, 26);           await shot('u80_grip_front');
  // ③ 末端侧视（+x，看铭牌/气路）
  await cam([T[0] + 0.26, T[1] + 0.04, T[2] - 0.20], T, 26);    await shot('u80_grip_plusX');
  // ④ 末端斜视
  await cam([T[0] + 0.24, T[1] + 0.16, T[2] - 0.26], T, 28);    await shot('u80_grip_iso');
  // ⑤ 爪口近景（略高，能看到爪底与底板的间隙）
  const J = W(97, 38, -26);
  await cam([J[0] + 0.10, J[1] + 0.09, J[2] - 0.30], J, 20);    await shot('u80_jaw_close');
  // ⑥ 场景内实景（默认视角，看与传送带/工作台的关系）
  await pg.evaluate(() => { window.__twin.resetView && window.__twin.resetView(); });
  await wait(900);                                              await shot('u80_in_scene');

  console.log('pageerror: ' + (errs.length ? errs.join(' | ') : '无'));
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
