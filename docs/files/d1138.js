// 探针：把 工装11 / 工装16 的几何克隆成高亮独立网格，隔离渲染看清形状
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
  await new Promise(r => server.listen(9323, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 900000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 900 });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('http://127.0.0.1:9323/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1800);

  const r = await pg.evaluate(() => {
    const TH = window.__THREE || window.THREE;
    const v = window.__twin; v.scene.updateMatrixWorld(true);
    const pick = n => { let r = null; v.scene.traverse(o => { if (o.name === n) r = o; }); return r; };
    // 全部隐藏
    v.scene.traverse(o => { if (o.isMesh) { o.__sv = o.visible; o.visible = false; } });
    const mk = (nm, color) => {
      const src = pick(nm);
      const g = src.geometry.clone();
      g.applyMatrix4(src.matrixWorld);
      const m = new TH.Mesh(g, new TH.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.25, side: TH.DoubleSide }));
      m.name = 'CLONE_' + nm;
      v.scene.add(m);
      return m;
    };
    const a = mk('工作台_工装11', 0xff8a2b);   // 橙
    const c = mk('工作台_工装16', 0x35c8ff);   // 青
    const bb = new TH.Box3().setFromObject(c);
    const sz = bb.getSize(new TH.Vector3());
    const ct = bb.getCenter(new TH.Vector3());
    return {
      size16: [sz.x, sz.y, sz.z].map(n => +(n * 1000).toFixed(1)),
      ctr16: [ct.x, ct.y, ct.z].map(n => +(n * 1000).toFixed(1)),
    };
  });
  console.log(JSON.stringify(r));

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

  const T = [1.40, 2.20, 2.16];
  await cam([1.40, 2.20, 1.72], T, 40);   await shot('iso_e11_16_front');
  await cam([1.90, 2.22, 1.90], T, 40);   await shot('iso_e11_16_iso');
  await cam([1.40, 2.55, 1.90], T, 40);   await shot('iso_e11_16_top');
  await cam([1.40, 2.16, 2.60], T, 40);   await shot('iso_e11_16_back');
  await cam([1.90, 2.16, 2.16], T, 40);   await shot('iso_e11_16_plusX');
  await cam([0.95, 2.16, 2.16], T, 40);   await shot('iso_e11_16_minusX');

  console.log('pageerror: ' + (errs.length ? errs.join(' | ') : '无'));
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
