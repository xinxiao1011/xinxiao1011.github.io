// 气缸新建核验：加载报错 / 气缸几何包围盒 / 静置近景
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
  await new Promise(r => server.listen(9269, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 600000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 860 });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  pg.on('console', m => { if (m.type() === 'error') console.log('[console.error] ' + m.text().slice(0, 220)); });
  await pg.goto('http://127.0.0.1:9269/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1400);

  const r = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, fa = v.flowAction, f = n => +n.toFixed(4);
    const out = {};
    out.cylExists = !!fa.cyl;
    if (fa.cyl) {
      const bb = new T.Box3().setFromObject(fa.cyl);
      out.cylBB = { min: [bb.min.x, bb.min.y, bb.min.z].map(f), max: [bb.max.x, bb.max.y, bb.max.z].map(f) };
      out.meshCount = (() => { let n = 0; fa.cyl.traverse(o => { if (o.isMesh) n++; }); return n; })();
      out.headZ = fa.cylHead ? f(fa.cylHead.position.z) : null;
      out.rodZ = fa.cylRod ? f(fa.cylRod.position.z) : null;
    }
    // 气缸是否与场景已有件干涉（用 TARGETS 射线粗查：气缸外接盒里有没有原场景实体）
    return out;
  });
  console.log(JSON.stringify(r, null, 1));

  const shots = [
    ['_cyl_new_iso.png', [1.38, 2.46, 0.42], [0.907, 2.05, -0.24], 28],
    ['_cyl_new_back.png', [0.907, 2.28, -1.02], [0.907, 2.04, -0.25], 30],
    ['_cyl_new_top.png', [1.05, 2.72, 0.10], [0.907, 2.05, -0.22], 30],
    ['_cyl_new_side.png', [0.30, 2.10, -0.24], [0.907, 2.05, -0.24], 30],
  ];
  for (const [n, cp, ct, fv] of shots) {
    await pg.evaluate((cp, ct, fv) => {
      const v = window.__twin, c = v.camera;
      v.setAutoRotate(false); v.setAnimationPlaying(false);
      document.querySelectorAll('.overlay').forEach(e => e.remove());
      v.labelsVisible = false; if (v.labelLayer) v.labelLayer.style.display = 'none';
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
