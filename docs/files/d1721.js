/**
 * 第 133b 轮：把三种「与小臂方位有关」的解在**标准机位**下各出一张（关掉标签，纯几何）。
 *   A: j1 = −51.55°  小臂 ⟂ 光轴 → 屏幕严格水平、整臂正对屏幕（当前）
 *   B: j1 = +90°     小臂沿 +X → 与滑桥1/2 的板面（x-y 面）平行，画面朝右下
 *   C: j1 = −90°     小臂沿 −X → 同一组板面，但朝反方向（画面朝左下）
 */
const puppeteer = require('puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = process.cwd();
const OUT = path.join(__dirname, '_scratch', 'round133b');
const PORT = 9540;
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

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  await new Promise(r => srv.listen(PORT, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new',
    args: ['--no-sandbox', '--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'],
  });
  const pg = await b.newPage();
  await pg.setViewport({ width: 1100, height: 900, deviceScaleFactor: 1 });
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 1800));

  await pg.evaluate(() => {
    const v = window.__twin;
    v.toggleLabels(false);
    document.querySelectorAll('.hud, .panel, .toolbar, .rail, #hud, #side, header, footer').forEach(e => e.style.visibility = 'hidden');
    document.body.classList.add('shot-mode');
  });

  for (const [tag, j1] of [['A_level', -51.546], ['B_plusX', 90], ['C_minusX', -90]]) {
    const info = await pg.evaluate((j) => {
      const v = window.__twin, T = window.__THREE, fa = v.flowAction;
      const D = r => +(r * 180 / Math.PI).toFixed(2);
      fa.idleJ1 = j * Math.PI / 180; fa.prevPose = fa.idlePose; fa.setPose(fa.idlePose);
      v.root.updateMatrixWorld(true);
      const W = o => o.getWorldPosition(new T.Vector3());
      const px = p => { const q = p.clone().project(v.camera); return [(q.x + 1) / 2 * innerWidth, (1 - q.y) / 2 * innerHeight]; };
      const p2 = px(W(fa.rigs.J2)), p3 = px(W(fa.rigs.J3)), p4 = px(W(fa.rigs.J4));
      const fx = p4[0] - p3[0], fy = p4[1] - p3[1];
      const fore = W(fa.rigs.J4).sub(W(fa.rigs.J3));
      return {
        j1: j, foreAz: D(Math.atan2(fore.z, fore.x)),
        tilt: +D(Math.atan2(-fy, Math.abs(fx))).toFixed(2),
        dir: fx < 0 ? 'left' : 'right', len: +Math.hypot(fx, fy).toFixed(0),
      };
    }, j1);
    await new Promise(r => setTimeout(r, 500));
    await pg.screenshot({ path: path.join(OUT, tag + '.png') });
    console.log(tag, JSON.stringify(info));
  }
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
