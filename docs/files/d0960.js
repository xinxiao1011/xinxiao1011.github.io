/**
 * 第 130 轮：俯视图上划一块矩形，网格射线扫一遍，统计命中的件名（认件用）。
 *   node tools/qa/pick_grid130.js X0 Y0 X1 Y1 [step]
 * 像素基于 probe_top130.js 的同一机位（1600×1200）。
 */
const puppeteer = require('puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = process.cwd();
const PORT = 9545;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.hdr': 'application/octet-stream' };
const srv = http.createServer((q, r) => {
  let u = decodeURIComponent(q.url.split('?')[0]); if (u === '/') u = '/index.html';
  fs.readFile(path.join(ROOT, u), (e, d) => {
    if (e) { r.writeHead(404); return r.end('nf'); }
    r.writeHead(200, { 'Content-Type': MIME[path.extname(u)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    r.end(d);
  });
});

(async () => {
  const [x0, y0, x1, y1, step = 2] = process.argv.slice(2).map(Number);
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
  const out = await pg.evaluate((x0, y0, x1, y1, step) => {
    const T = window.__THREE, v = window.__twin;
    v.setAutoRotate(false);
    const bench = new T.Box3();
    v.root.traverse(o => { if (o.isMesh && o.geometry && /^工作台/.test(o.name || '')) bench.union(new T.Box3().setFromObject(o)); });
    const c = bench.getCenter(new T.Vector3()), s = bench.getSize(new T.Vector3());
    const span = Math.max(s.x, s.z);
    v.controls.minDistance = 0.001; v.controls.maxDistance = 1e5;
    v.camera.position.set(c.x, c.y + span * 1.30, c.z + 0.0001);
    v.controls.target.set(c.x, c.y, c.z);
    v.camera.near = 0.01; v.camera.far = 1e5;
    v.camera.updateProjectionMatrix(); v.controls.update(); v.camera.updateMatrixWorld(true);
    const rc = new T.Raycaster();
    const tally = new Map();
    for (let py = y0; py <= y1; py += step) {
      for (let px = x0; px <= x1; px += step) {
        const ndc = new T.Vector2((px / 1600) * 2 - 1, -(py / 1200) * 2 + 1);
        rc.setFromCamera(ndc, v.camera);
        const h = rc.intersectObject(v.root, true).find(x => x.object.visible && x.object.isMesh);
        if (!h) continue;
        const nm = h.object.name;
        const e = tally.get(nm) || { n: 0, minY: 9e9, maxY: -9e9 };
        e.n++; e.minY = Math.min(e.minY, h.point.y); e.maxY = Math.max(e.maxY, h.point.y);
        tally.set(nm, e);
      }
    }
    return [...tally.entries()]
      .sort((a, b) => b[1].n - a[1].n)
      .map(([nm, e]) => ({ nm, n: e.n, topY: +(e.maxY * 419.1).toFixed(0) }));
  }, x0, y0, x1, y1, step);
  for (const r of out) console.log(String(r.n).padStart(5), r.nm.padEnd(18), 'topY(mm)=', r.topY);
  await b.close(); srv.close();
})();
