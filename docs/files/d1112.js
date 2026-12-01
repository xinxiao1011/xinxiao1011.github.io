/**
 * 第 129 轮取证：工作台在画面上到底偏了多少、是不是装不下。
 *   ① 量 root 包围盒 / 工作台实体（`工作台_*`）包围盒 / 当前相机；
 *   ② 把工作台 8 个角点投到 NDC，看左右上下各占多少（|x|>1 就是被裁掉）；
 *   ③ 按用户的窗口比例（715×1024）和常规 16:9 各出一张图。
 */
const puppeteer = require('puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = process.cwd();
const OUT = path.join(__dirname, '_scratch', 'round129');
const PORT = 9531;
const MIME = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css',
  '.glb': 'model/gltf-binary', '.wasm': 'application/wasm',
  '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml', '.hdr': 'application/octet-stream',
};
const srv = http.createServer((q, r) => {
  let u = decodeURIComponent(q.url.split('?')[0]);
  if (u === '/') u = '/index.html';
  fs.readFile(path.join(ROOT, u), (e, d) => {
    if (e) { r.writeHead(404); return r.end('nf'); }
    r.writeHead(200, { 'Content-Type': MIME[path.extname(u)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    r.end(d);
  });
});

const MEASURE = () => {
  const T = window.__THREE, v = window.__twin;
  const bench = new T.Box3();
  v.root.traverse(o => {
    if (!o.isMesh || !o.geometry) return;
    if (!/^工作台/.test(o.name || '')) return;
    const b = new T.Box3().setFromObject(o);
    bench.union(b);
  });
  const rootBox = new T.Box3().setFromObject(v.root);
  const proj = (box) => {
    const c = box.getCenter(new T.Vector3());
    const s = box.getSize(new T.Vector3());
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (let i = 0; i < 8; i++) {
      const p = new T.Vector3(
        c.x + (i & 1 ? s.x / 2 : -s.x / 2),
        c.y + (i & 2 ? s.y / 2 : -s.y / 2),
        c.z + (i & 4 ? s.z / 2 : -s.z / 2),
      ).project(v.camera);
      x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x);
      y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y);
    }
    return { x: [+x0.toFixed(3), +x1.toFixed(3)], y: [+y0.toFixed(3), +y1.toFixed(3)] };
  };
  const fmt = (b) => ({
    min: b.min.toArray().map(n => +n.toFixed(3)),
    max: b.max.toArray().map(n => +n.toFixed(3)),
    size: b.getSize(new T.Vector3()).toArray().map(n => +n.toFixed(3)),
    center: b.getCenter(new T.Vector3()).toArray().map(n => +n.toFixed(3)),
  });
  return {
    aspect: +v.camera.aspect.toFixed(4),
    cam: v.camera.position.toArray().map(n => +n.toFixed(3)),
    target: v.controls.target.toArray().map(n => +n.toFixed(3)),
    dist: +v.camera.position.distanceTo(v.controls.target).toFixed(3),
    root: fmt(rootBox),
    bench: fmt(bench),
    ndcRoot: proj(rootBox),
    ndcBench: proj(bench),
  };
};

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  await new Promise(r => srv.listen(PORT, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new',
    args: ['--no-sandbox', '--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'],
  });
  const out = {};
  for (const [tag, w, h] of [['narrow', 715, 1024], ['wide', 1600, 900]]) {
    const pg = await b.newPage();
    await pg.setViewport({ width: w, height: h, deviceScaleFactor: 1 });
    await pg.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'load' });
    await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
    await new Promise(r => setTimeout(r, 1600));
    out[tag] = await pg.evaluate(MEASURE);
    await pg.screenshot({ path: path.join(OUT, `before_${tag}.png`) });
    await pg.close();
  }
  console.log(JSON.stringify(out, null, 1));
  await b.close();
  srv.close();
})();
