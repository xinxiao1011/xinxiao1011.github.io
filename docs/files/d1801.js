// 只留下「下料机械手」这一组，其余全部隐藏 —— 用来单独看滑台 → 夹爪的层叠是否咬合。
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
  await new Promise(r => server.listen(9335, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 900000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1100, height: 1000 });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('http://127.0.0.1:9335/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1600);

  const info = await pg.evaluate(() => {
    const v = window.__twin, TH = window.__THREE;
    let arm = null;
    v.scene.traverse(o => { if (o.name === '下料机械手' && o.isGroup) arm = o; });
    if (!arm) return { err: 'no arm group' };
    // 隐藏场景里不属于本组的一切
    const keep = new Set(); arm.traverse(o => keep.add(o));
    v.scene.traverse(o => { if ((o.isMesh || o.isLine) && !keep.has(o)) o.visible = false; });
    arm.traverse(o => { if (o.isMesh) o.visible = true; });
    const rows = [];
    arm.traverse(o => {
      if (!o.isMesh) return;
      const bb = new TH.Box3().setFromObject(o); if (bb.isEmpty()) return;
      const s = bb.getSize(new TH.Vector3()), c = bb.getCenter(new TH.Vector3());
      rows.push({
        n: o.name || '(mesh)', mat: (o.material && o.material.name) || '',
        tris: o.geometry && o.geometry.index ? o.geometry.index.count / 3 : (o.geometry ? o.geometry.attributes.position.count / 3 : 0),
        size: [+(s.x * 1000).toFixed(1), +(s.y * 1000).toFixed(1), +(s.z * 1000).toFixed(1)],
        ctr: [+(c.x * 1000).toFixed(1), +(c.y * 1000).toFixed(1), +(c.z * 1000).toFixed(1)],
      });
    });
    return { rows };
  });
  console.log('本组网格：');
  for (const r of info.rows) console.log('  ' + r.n.padEnd(12) + ' ' + r.mat.padEnd(10) + ' tris ' + String(r.tris).padStart(6) + '  size ' + JSON.stringify(r.size) + '  ctr ' + JSON.stringify(r.ctr));

  const cam = async (pos, tgt, fov) => {
    await pg.evaluate((p, t, f) => {
      const v = window.__twin, c = v.camera;
      c.fov = f; c.updateProjectionMatrix();
      c.position.set(p[0], p[1], p[2]);
      v.controls.target.set(t[0], t[1], t[2]); v.controls.update();
      c.lookAt(t[0], t[1], t[2]); c.updateMatrixWorld(true);
    }, pos, tgt, fov);
    await wait(420);
    const real = await pg.evaluate(() => {
      const c = window.__twin.camera;
      return [+c.position.x.toFixed(3), +c.position.y.toFixed(3), +c.position.z.toFixed(3)];
    });
    return real;
  };
  const shot = async n => { await pg.screenshot({ path: path.join(OUT, n + '.png') }); console.log('  → ' + n); };

  const T = [1.419, 2.155, 2.163];
  console.log('机位实测：');
  console.log('  front  ' + JSON.stringify(await cam([1.419, 2.155, 1.28], T, 30)));  await shot('go_front');
  console.log('  iso    ' + JSON.stringify(await cam([1.90, 2.50, 1.50], T, 30)));   await shot('go_iso');
  console.log('  plusX  ' + JSON.stringify(await cam([2.30, 2.155, 2.163], T, 30))); await shot('go_plusX');
  console.log('  minusX ' + JSON.stringify(await cam([0.54, 2.155, 2.163], T, 30))); await shot('go_minusX');
  console.log('  top    ' + JSON.stringify(await cam([1.419, 3.20, 2.30], T, 30))); await shot('go_top');
  console.log('  below  ' + JSON.stringify(await cam([1.419, 1.50, 1.95], T, 34))); await shot('go_below');

  console.log('pageerror: ' + (errs.length ? errs.join(' | ') : '无'));
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
