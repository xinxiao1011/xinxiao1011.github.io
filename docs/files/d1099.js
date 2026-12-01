// 流程七：扫台面01（固定台）区域的盒子/散热器几何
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
  await new Promise(r => server.listen(9298, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 900000, args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
  pg.on('pageerror', e => console.log('[err] ' + e.message));
  await pg.goto(`http://127.0.0.1:9298/index.html?v=` + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1000);

  const out = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, L = [];
    const f = (x, n = 4) => (+x).toFixed(n);
    v.scene.updateMatrixWorld(true);

    // 台面01 大区域：x[-1.05,-0.05] z[-0.05,0.85] y[1.55,2.35]
    const X0 = -1.05, X1 = -0.05, Z0 = -0.05, Z1 = 0.85, Y0 = 1.55, Y1 = 2.35;
    const hits = [];
    v.scene.traverse(o => {
      if (!o.isMesh || o.visible === false) return;
      const bb = new T.Box3().setFromObject(o);
      if (bb.isEmpty()) return;
      const cx = (bb.min.x + bb.max.x) / 2, cy = (bb.min.y + bb.max.y) / 2, cz = (bb.min.z + bb.max.z) / 2;
      if (cx < X0 || cx > X1 || cz < Z0 || cz > Z1 || cy < Y0 || cy > Y1) return;
      const sz = [bb.max.x - bb.min.x, bb.max.y - bb.min.y, bb.max.z - bb.min.z];
      hits.push({ n: o.name || '(无名)', bb, sz, vc: o.geometry.attributes.position.count });
    });
    hits.sort((a, c) => (a.bb.min.y - c.bb.min.y) || (c.sz[0] - a.sz[0]));
    L.push('=== 台面01 上方的 mesh（按 y 底升序）===');
    hits.forEach(h => L.push(`  ${h.n.padEnd(30)} x[${f(h.bb.min.x, 3)},${f(h.bb.max.x, 3)}] y[${f(h.bb.min.y, 3)},${f(h.bb.max.y, 3)}] z[${f(h.bb.min.z, 3)},${f(h.bb.max.z, 3)}]  ${(h.sz[0] * 1000).toFixed(1)}×${(h.sz[1] * 1000).toFixed(1)}×${(h.sz[2] * 1000).toFixed(1)}  v=${h.vc}`));

    return L.join('\n');
  });
  console.log(out);
  await b.close(); server.close();
})();
