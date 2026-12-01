/**
 * 第 127 轮验证：换 4 个观察方位，待机 j1 是否都收敛到「小臂方位 = 相机方位」。
 * 判据：|j1 − (90° − camAz)| ≤ 0.1°；小臂水平方向与「底座→相机」方向点积 ≈ +1。
 */
const puppeteer = require('puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = process.cwd();
const OUT = path.join(__dirname, '_scratch', 'round127');
const PORT = 9517;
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
  await pg.setViewport({ width: 1200, height: 800, deviceScaleFactor: 1 });
  const errs = [];
  pg.on('pageerror', e => errs.push('pageerror: ' + e.message));
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 1500));
  await pg.evaluate(() => window.__twin.toggleLabels(false));

  const rows = [];
  for (const az of [51.09, 120, 180, 300]) {
    await pg.evaluate((a) => {
      const v = window.__twin, T = window.__THREE, fa = v.flowAction;
      const base = fa.rigs.J1.getWorldPosition(new T.Vector3());
      const r = Math.PI * a / 180;
      const dist = Math.hypot(v.camera.position.x - base.x, v.camera.position.z - base.z);
      v.camera.position.set(base.x + Math.cos(r) * dist, v.camera.position.y, base.z + Math.sin(r) * dist);
      v.camera.lookAt(base.x, base.y + 0.9, base.z);
      if (v.controls) { v.controls.target.set(base.x, base.y + 0.9, base.z); v.controls.update(); }
    }, az);
    // 等转身追上来（90°/s，最长 180° → 2 s）
    await new Promise(r => setTimeout(r, 3000));
    const m = await pg.evaluate(() => {
      const v = window.__twin, T = window.__THREE, fa = v.flowAction;
      const base = fa.rigs.J1.getWorldPosition(new T.Vector3());
      const q = fa.rigs.J1.quaternion;
      const j1 = Math.atan2(2 * q.w * q.y, 1 - 2 * q.y * q.y) * 180 / Math.PI;
      const p3 = fa.rigs.J3.getWorldPosition(new T.Vector3());
      const p5 = fa.rigs.J5.getWorldPosition(new T.Vector3());
      const fore = new T.Vector3(p5.x - p3.x, 0, p5.z - p3.z).normalize();
      const toCam = new T.Vector3(v.camera.position.x - base.x, 0, v.camera.position.z - base.z).normalize();
      const camAz = Math.atan2(toCam.z, toCam.x) * 180 / Math.PI;
      return {
        camAz: +camAz.toFixed(3),
        j1: +j1.toFixed(3),
        want: +(90 - camAz).toFixed(3),
        err: +(j1 - (90 - camAz)).toFixed(3),
        dotToCam: +fore.dot(toCam).toFixed(5),
        foreAz: +(Math.atan2(fore.z, fore.x) * 180 / Math.PI).toFixed(2),
      };
    });
    rows.push(m);
    await pg.screenshot({ path: path.join(OUT, `az_${Math.round(az)}.png`), clip: { x: 300, y: 30, width: 560, height: 700 } });
  }

  const bad = rows.filter(r => Math.abs(r.err) > 0.1 || Math.abs(r.dotToCam - 1) > 1e-3);
  console.log(JSON.stringify({ rows, errs, ok: bad.length === 0 }, null, 1));
  await b.close();
  srv.close();
})();
