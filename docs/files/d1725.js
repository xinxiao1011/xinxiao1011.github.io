/**
 * 第 136 轮：默认机位下把固定台投到屏幕，按屏幕范围裁剪并放大 —— 与用户截图同角度对照。
 */
const puppeteer = require('puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = process.cwd();
const PORT = 9549;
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

const OUT = 'tools/qa/_scratch/round136';
fs.mkdirSync(OUT, { recursive: true });

(async () => {
  await new Promise(r => srv.listen(PORT, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new',
    args: ['--no-sandbox', '--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'],
  });
  const pg = await b.newPage();
  await pg.setViewport({ width: 1600, height: 1000, deviceScaleFactor: 1 });
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 3000));

  const info = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, fa = v.flowAction;
    v.toggleLabels && v.toggleLabels(false);
    // 面板 / HUD 全隐
    document.querySelectorAll('header, footer, .hud, .panel, .toolbar, .rail, #hud, #side, #tip, .hover-tip, canvas + div')
      .forEach(e => { e.style.visibility = 'hidden'; });
    // 盒子摆到当前落位
    fa.box.position.set(0.4165, 2.0100 + 0.0585, 0.1233);
    fa.box.visible = true;
    fa.setPose(fa.idlePose);
    // 固定台四角 + 盒心投影
    const pts = {
      c: new T.Vector3(0.4159, 2.010, 0.1220),
      x0: new T.Vector3(0.2344, 2.010, 0.1220),
      x1: new T.Vector3(0.5974, 2.010, 0.1220),
      z0: new T.Vector3(0.4159, 2.010, -0.2263),
      z1: new T.Vector3(0.4159, 2.010, 0.4704),
      box: new T.Vector3(0.4165, 2.0515, 0.1233),
    };
    const el = v.renderer.domElement, rect = el.getBoundingClientRect();
    const w = rect.width, h = rect.height;
    const out = { w, h, left: rect.left, top: rect.top, cam: [v.camera.position.x, v.camera.position.y, v.camera.position.z].map(n => +n.toFixed(3)) };
    for (const [k, p] of Object.entries(pts)) {
      const q = p.clone().project(v.camera);
      out[k] = [Math.round(rect.left + (q.x * 0.5 + 0.5) * w), Math.round(rect.top + (-q.y * 0.5 + 0.5) * h)];
    }
    return out;
  });
  console.log(JSON.stringify(info));
  await new Promise(r => setTimeout(r, 500));
  await pg.screenshot({ path: path.join(OUT, 'default_full.png') });
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
