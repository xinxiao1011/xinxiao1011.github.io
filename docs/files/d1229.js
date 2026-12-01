/**
 * 第 130 轮：俯视全台出图（认件用）。
 *   node tools/qa/probe_top130.js  → tools/qa/_scratch/round130/top.png
 */
const puppeteer = require('puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = process.cwd();
const OUT = path.join(__dirname, '_scratch', 'round130');
if (!fs.existsSync(OUT)) fs.mkdirSync(OUT, { recursive: true });
const PORT = 9542;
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
  v.labelLayer.style.display = 'none';
  document.querySelectorAll('.overlay').forEach(e => e.remove());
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
  v.camera.updateProjectionMatrix();
  v.controls.update();
  v.camera.updateMatrixWorld(true);
  const r2 = v.renderer.domElement.getBoundingClientRect();
  return { rect: [Math.round(r2.left), Math.round(r2.top), Math.round(r2.width), Math.round(r2.height)], c: c.toArray().map(n => +n.toFixed(3)), s: s.toArray().map(n => +n.toFixed(3)), cam: v.camera.position.toArray().map(n => +n.toFixed(3)) };
};

(async () => {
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
  await new Promise(r => setTimeout(r, 900));
  const info = await pg.evaluate(SETUP);
  console.log('bench', JSON.stringify(info));
  await new Promise(r => setTimeout(r, 500));
  const [rx, ry, rw, rh] = info.rect;
  await pg.screenshot({ path: path.join(OUT, 'top.png'), clip: { x: rx, y: ry, width: rw, height: rh } });
  fs.writeFileSync(path.join(OUT, 'rect.json'), JSON.stringify(info.rect));
  console.log('saved top.png');
  await b.close(); srv.close();
})();
