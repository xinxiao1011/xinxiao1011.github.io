// 推料台四向近景 + 背后空间/托料面实测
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
  await new Promise(r => server.listen(9267, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 600000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 860 });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('http://127.0.0.1:9267/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1200);

  const r = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, f = n => +n.toFixed(4);
    const meshes = [];
    v.root.traverse(o => { if (o.isMesh && o.visible !== false && o.geometry) meshes.push(o); });
    v.batches.forEach(m => meshes.push(m));
    const rc = new T.Raycaster();
    const skip = new Set([v.root.getObjectByName('工作台_工装10')]);
    const shot = (o, d, far = 4) => {
      rc.set(o, d.clone().normalize()); rc.far = far;
      return rc.intersectObjects(meshes, false)
        .filter(h => !skip.has(h.object)).slice(0, 3)
        .map(h => ({ at: f(h.distance), p: [f(h.point.x), f(h.point.y), f(h.point.z)], obj: h.object.name || '(batch)' }));
    };
    const V = (x, y, z) => new T.Vector3(x, y, z);
    const out = {};

    // 1) 托料面：从件底四个角往下打
    out.under = [];
    for (const [dx, dz] of [[-0.03, -0.03], [0.03, -0.03], [-0.03, 0.03], [0.03, 0.03], [0, 0]]) {
      out.under.push({ at: [f(0.9073 + dx), f(-0.1653 + dz)], hit: shot(V(0.9073 + dx, 2.0200, -0.1653 + dz), V(0, -1, 0), 0.6) });
    }
    // 2) 背后空间：从方块背面往后打
    out.back = [];
    for (const y of [2.140, 2.056, 1.980, 1.900, 1.800]) {
      out.back.push({ y, hit: shot(V(0.9073, y, -0.42), V(0, 0, -1), 2.0) });
    }
    // 3) 背景体（背后有什么）：从上往下打几个 z
    out.behindTop = [];
    for (const z of [-0.45, -0.55, -0.65, -0.75]) {
      out.behindTop.push({ z, hit: shot(V(0.9073, 2.60, z), V(0, -1, 0), 1.4) });
    }
    // 4) 推料槽横截面：在 z=-0.30 处横扫
    out.section = [];
    for (const y of [2.140, 2.090, 2.050, 2.010, 1.970]) {
      const hitL = shot(V(0.75, y, -0.30), V(1, 0, 0), 0.6);
      out.section.push({ y, 从左往右: hitL });
    }
    // 5) 槽内顶部/底部：z=-0.30 处竖扫
    out.slotVert = [];
    for (const x of [0.880, 0.9073, 0.935]) {
      out.slotVert.push({ x, up: shot(V(x, 2.0560, -0.30), V(0, 1, 0), 0.5), down: shot(V(x, 2.0560, -0.30), V(0, -1, 0), 0.5) });
    }
    return out;
  });

  console.log('=== 件底下方（托料面） ===');
  r.under.forEach(t => console.log(' at ' + JSON.stringify(t.at) + ' → ' + JSON.stringify(t.hit)));
  console.log('\n=== 方块背面往后（z−） ===');
  r.back.forEach(t => console.log(' y=' + t.y + ' → ' + JSON.stringify(t.hit)));
  console.log('\n=== 背后上方 ===');
  r.behindTop.forEach(t => console.log(' z=' + t.z + ' → ' + JSON.stringify(t.hit)));
  console.log('\n=== z=−0.30 横向截面 ===');
  r.section.forEach(t => console.log(' y=' + t.y + ' → ' + JSON.stringify(t.从左往右)));
  console.log('\n=== z=−0.30 竖向 ===');
  r.slotVert.forEach(t => console.log(' x=' + t.x + ' up=' + JSON.stringify(t.up) + ' down=' + JSON.stringify(t.down)));

  // 四向近景
  const shots = [
    ['_cyl_front.png', [0.9073, 2.20, 0.62], [0.9073, 2.05, -0.17], 30],
    ['_cyl_back.png', [0.9073, 2.24, -1.05], [0.9073, 2.05, -0.20], 30],
    ['_cyl_left.png', [0.30, 2.20, -0.17], [0.9073, 2.05, -0.17], 30],
    ['_cyl_top.png', [0.9073, 3.05, -0.16], [0.9073, 2.02, -0.17], 30],
    ['_cyl_iso.png', [1.42, 2.62, 0.72], [0.907, 2.06, -0.18], 30],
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
    await wait(420);
    await pg.screenshot({ path: path.join(ROOT, '_checks/' + n) });
  }
  console.log('\npageerror: ' + (errs.length ? errs.join(' | ') : '无'));
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
