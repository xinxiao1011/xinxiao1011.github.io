// 探针：用 6 个裁剪面切出 工装16 所在空间的剖切视图（不受合批影响）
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
  await new Promise(r => server.listen(9326, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 900000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1100, height: 900 });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('http://127.0.0.1:9326/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1800);

  // 设定裁剪盒（世界米）
  const setClip = async (box) => {
    const r = await pg.evaluate((bx) => {
      const TH = window.__THREE || window.THREE;
      const v = window.__twin;
      const mk = (n, c) => new TH.Plane(new TH.Vector3(n[0], n[1], n[2]), c);
      const P = [
        mk([1, 0, 0], -bx.x0), mk([-1, 0, 0], bx.x1),
        mk([0, 1, 0], -bx.y0), mk([0, -1, 0], bx.y1),
        mk([0, 0, 1], -bx.z0), mk([0, 0, -1], bx.z1),
      ];
      v.renderer.clippingPlanes = P;
      v.renderer.localClippingEnabled = true;
      v.scene.traverse(o => { if (o.isMesh && o.material) { const ms = Array.isArray(o.material) ? o.material : [o.material]; ms.forEach(m => { m.clipShadows = true; m.needsUpdate = true; }); } });
      return P.length;
    }, box);
    return r;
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

  // 盒子：x 1.22~1.58, y 1.98~2.32, z 2.00~2.32
  await setClip({ x0: 1.22, x1: 1.58, y0: 1.98, y1: 2.32, z0: 2.00, z1: 2.32 });
  const C = [1.40, 2.15, 2.16];
  await cam([1.40, 2.15, 1.55], C, 34);  await shot('cut_a');
  await cam([1.95, 2.15, 2.16], C, 34);  await shot('cut_b');
  await cam([1.40, 2.62, 2.16], C, 34);  await shot('cut_c');
  await cam([1.75, 2.45, 1.80], C, 36);  await shot('cut_d');

  // 竖向更大范围（看工装11 如何连下来）
  await setClip({ x0: 1.20, x1: 1.58, y0: 1.98, y1: 2.62, z0: 2.02, z1: 2.32 });
  const C2 = [1.36, 2.30, 2.17];
  await cam([1.36, 2.30, 1.45], C2, 36);  await shot('cutV_a');
  await cam([1.98, 2.28, 2.17], C2, 36);  await shot('cutV_b');
  await cam([1.30, 2.72, 2.17], C2, 36);  await shot('cutV_c');

  console.log('pageerror: ' + (errs.length ? errs.join(' | ') : '无'));
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
