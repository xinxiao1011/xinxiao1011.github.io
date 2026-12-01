// 下料机械手单体：多角度 + 爪指特写（沿用 shot_solo80 已验证的隐藏逻辑）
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
const OUT = path.join(ROOT, '_checks', 'ref');
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  await new Promise(r => server.listen(9317, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 900000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1100, height: 1240 });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('http://127.0.0.1:9317/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1500);

  await pg.evaluate(() => {
    document.querySelectorAll('.overlay,.panel,.sidebar,#hud,.topbar,.statusbar,.dock,.toolbar').forEach(e => e.style.display = 'none');
    // 只关标签层（.lb / .lb-stem / .lb-dot 都在 labelLayer 里）
    document.querySelectorAll('.lb,.lb-stem,.lb-dot').forEach(e => e.style.display = 'none');
    const v = window.__twin;
    v.scene.traverse(o => { if (o.isCSS2DObject) o.visible = false; });
    const keep = v.scene.getObjectByName('下料机械手');
    v.root.visible = false;
    v.scene.traverse(o => { if (o.isMesh && !keep.getObjectById(o.id)) o.visible = false; });
  });

  const cam = async (pos, tgt, fov) => {
    await pg.evaluate((p, t, f) => {
      const v = window.__twin, c = v.camera;
      c.fov = f; c.updateProjectionMatrix();
      c.position.set(p[0], p[1], p[2]);
      v.controls.target.set(t[0], t[1], t[2]); v.controls.update();
      c.lookAt(t[0], t[1], t[2]); c.updateMatrixWorld(true);
    }, pos, tgt, fov);
    await wait(450);
  };
  const shot = async n => { await pg.screenshot({ path: path.join(OUT, n + '.png') }); console.log('  ' + n); };

  const K = 0.00238555, OX = 0.908, OY = 1.6979, OZ = 2.177;
  const W = (x, y, z) => [OX + x * K, OY + y * K, OZ + z * K];

  const T = W(97, 96, -26);                       // 末端中心（y 20..175）
  await cam([T[0], T[1], T[2] - 0.30], T, 34);              await shot('j2_front');
  await cam([T[0] + 0.30, T[1], T[2]], T, 34);              await shot('j2_plusX');
  await cam([T[0] - 0.30, T[1], T[2]], T, 34);              await shot('j2_minusX');
  await cam([T[0] + 0.20, T[1] + 0.18, T[2] - 0.22], T, 34); await shot('j2_iso');

  // 爪口区（y 16..70）特写
  const Jt = W(97, 44, -26);
  await cam([Jt[0], Jt[1], Jt[2] - 0.17], Jt, 26);          await shot('j2_jaw_front');
  await cam([Jt[0] + 0.05, Jt[1] - 0.13, Jt[2] - 0.10], Jt, 28); await shot('j2_jaw_below');
  await cam([Jt[0] + 0.17, Jt[1] + 0.03, Jt[2] - 0.06], Jt, 26); await shot('j2_jaw_side');

  console.log('pageerror: ' + (errs.length ? errs.join(' | ') : '无'));
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
