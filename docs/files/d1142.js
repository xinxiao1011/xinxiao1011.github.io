// 探针：隐藏新重建的下料机械手，剖切出图看「原始 CAD」在工装16 一带的装配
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
  await new Promise(r => server.listen(9327, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 900000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1100, height: 900 });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('http://127.0.0.1:9327/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1800);

  await pg.evaluate(() => {
    const v = window.__twin;
    if (v.unloadArm && v.unloadArm.group) v.unloadArm.group.visible = false;   // 隐藏新重建整机
    window.__twin.labels && (v.labels.visible = false);
  });

  const setClip = async (box) => {
    await pg.evaluate((bx) => {
      const TH = window.__THREE || window.THREE;
      const v = window.__twin;
      const mk = (n, c) => new TH.Plane(new TH.Vector3(n[0], n[1], n[2]), c);
      v.renderer.clippingPlanes = [
        mk([1, 0, 0], -bx.x0), mk([-1, 0, 0], bx.x1),
        mk([0, 1, 0], -bx.y0), mk([0, -1, 0], bx.y1),
        mk([0, 0, 1], -bx.z0), mk([0, 0, -1], bx.z1),
      ];
      v.renderer.localClippingEnabled = true;
      v.scene.traverse(o => { if (o.isMesh && o.material) { (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => { m.needsUpdate = true; }); } });
    }, box);
    await wait(320);
  };
  const cam = async (pos, tgt, fov) => {
    await pg.evaluate((p, t, f) => {
      const v = window.__twin, c = v.camera;
      c.fov = f; c.updateProjectionMatrix();
      c.position.set(p[0], p[1], p[2]);
      v.controls.target.set(t[0], t[1], t[2]); v.controls.update();
      c.lookAt(t[0], t[1], t[2]); c.updateMatrixWorld(true);
    }, pos, tgt, fov);
    await wait(430);
  };
  const shot = async n => { await pg.screenshot({ path: path.join(OUT, n + '.png') }); console.log('  ' + n); };

  // 大盒：x 1.15~1.62, y 1.90~2.70, z 1.95~2.40
  await setClip({ x0: 1.15, x1: 1.62, y0: 1.90, y1: 2.70, z0: 1.95, z1: 2.40 });
  const C = [1.38, 2.28, 2.17];
  await cam([1.38, 2.28, 1.30], C, 38);  await shot('orig_a_front');
  await cam([1.38, 2.28, 3.02], C, 38);  await shot('orig_b_back');
  await cam([2.02, 2.28, 2.17], C, 38);  await shot('orig_c_plusX');
  await cam([0.78, 2.30, 2.17], C, 38);  await shot('orig_d_minusX');
  await cam([1.36, 2.92, 2.17], C, 38);  await shot('orig_e_top');
  await cam([1.95, 2.50, 1.42], C, 40);  await shot('orig_f_iso');

  // 只看 工装16 一层的近距离
  await setClip({ x0: 1.25, x1: 1.58, y0: 2.00, y1: 2.20, z0: 2.02, z1: 2.32 });
  const C2 = [1.41, 2.10, 2.17];
  await cam([1.41, 2.10, 1.72], C2, 32);  await shot('orig_g16_front');
  await cam([1.85, 2.12, 2.17], C2, 32);  await shot('orig_g16_plusX');
  await cam([1.41, 2.42, 2.17], C2, 32);  await shot('orig_g16_top');

  console.log('pageerror: ' + (errs.length ? errs.join(' | ') : '无'));
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
