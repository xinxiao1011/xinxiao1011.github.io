// 用竖直射线网格扫描「夹爪待建空间」：每列报出被实体占据的 y 区间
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
(async () => {
  await new Promise(r => server.listen(9313, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 900000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 900 });
  await pg.goto('http://127.0.0.1:9313/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1200);

  const out = await pg.evaluate(() => {
    const THREE = window.__THREE, v = window.__twin;
    const K = 0.00238555, OX = 0.908, OY = 1.6979, OZ = 2.177;
    const W = (x, y, z) => new THREE.Vector3(OX + x * K, OY + y * K, OZ + z * K);
    const self = v.scene.getObjectByName('下料机械手');
    const targets = [];
    v.scene.traverse(o => {
      if (!o.isMesh || !o.visible) return;
      let n = o; while (n) { if (n === self) return; n = n.parent; }
      targets.push(o);
    });
    const cols = [];
    for (let x = 60; x <= 140; x += 10) {
      for (let z = -55; z <= -5; z += 10) {
        const from = W(x, -30, z), to = W(x, 190, z);
        const dir = to.clone().sub(from).normalize();
        const rc = new THREE.Raycaster(from, dir, 0, from.distanceTo(to));
        const hits = rc.intersectObjects(targets, true);
        const segs = [];
        for (const h of hits) {
          const y = Math.round((h.point.y - OY) / K);
          const nm = h.object.name || '(无名)';
          if (segs.length && Math.abs(y - segs[segs.length - 1].y) <= 2) continue;
          segs.push({ y, nm });
        }
        if (segs.length) cols.push({ x, z, segs: segs.slice(0, 6) });
      }
    }
    return { total: 9 * 6, occupied: cols.length, cols };
  });
  console.log(JSON.stringify(out, null, 1));
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
