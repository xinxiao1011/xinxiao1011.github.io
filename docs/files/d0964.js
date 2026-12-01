/**
 * 第 130 轮：俯视图上点选 → 射线命中 → 打印件名（认件用）。
 *   node tools/qa/pick_top130.js PX PY [PX2 PY2 ...]
 * 像素坐标基于 probe_top130.js 生成的 top.png（1600×1200，同一机位）。
 */
const puppeteer = require('puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = process.cwd();
const PORT = 9543;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.hdr': 'application/octet-stream' };
const srv = http.createServer((q, r) => {
  let u = decodeURIComponent(q.url.split('?')[0]); if (u === '/') u = '/index.html';
  fs.readFile(path.join(ROOT, u), (e, d) => {
    if (e) { r.writeHead(404); return r.end('nf'); }
    r.writeHead(200, { 'Content-Type': MIME[path.extname(u)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    r.end(d);
  });
});

const SETUP = () => {
  const T = window.__THREE, v = window.__twin;
  v.setAutoRotate(false);
  const bench = new T.Box3();
  v.root.traverse(o => {
    if (!o.isMesh || !o.geometry) return;
    if (!/^工作台/.test(o.name || '')) return;
    bench.union(new T.Box3().setFromObject(o));
  });
  const c = bench.getCenter(new T.Vector3()), s = bench.getSize(new T.Vector3());
  const span = Math.max(s.x, s.z);
  v.controls.minDistance = 0.001; v.controls.maxDistance = 1e5;
  v.camera.position.set(c.x, c.y + span * 1.30, c.z + 0.0001);
  v.controls.target.set(c.x, c.y, c.z);
  v.camera.near = 0.01; v.camera.far = 1e5;
  v.camera.updateProjectionMatrix(); v.controls.update(); v.camera.updateMatrixWorld(true);
};

(async () => {
  const pts = [];
  const a = process.argv.slice(2).map(Number);
  for (let i = 0; i + 1 < a.length; i += 2) pts.push([a[i], a[i + 1]]);
  await new Promise(r => srv.listen(PORT, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new',
    args: ['--no-sandbox', '--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'],
  });
  const pg = await b.newPage();
  await pg.setViewport({ width: 1600, height: 1200 });
  await pg.goto(`http://127.0.0.1:${PORT}/index.html?v=${Date.now()}`, { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 800));
  await pg.evaluate(SETUP);
  await new Promise(r => setTimeout(r, 300));
  const out = await pg.evaluate((pts) => {
    const T = window.__THREE, v = window.__twin;
    const rc = new T.Raycaster();
    const res = [];
    for (const [px, py] of pts) {
      const ndc = new T.Vector2((px / 1600) * 2 - 1, -(py / 1200) * 2 + 1);
      rc.setFromCamera(ndc, v.camera);
      const hits = rc.intersectObject(v.root, true).filter(h => h.object.visible && h.object.isMesh);
      res.push({
        px, py,
        hits: hits.slice(0, 6).map(h => ({
          name: h.object.name,
          d: +h.distance.toFixed(3),
          p: h.point.toArray().map(n => +n.toFixed(3)),
        })),
      });
    }
    return res;
  }, pts);
  console.log(JSON.stringify(out, null, 1));
  await b.close(); srv.close();
})();
