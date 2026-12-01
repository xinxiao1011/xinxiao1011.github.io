/**
 * 第 127 轮出图：默认机位（用户平常看的那个视角）+ 实体照同机位近景。
 * 只出图，不改状态：autoAim 开着，等它自己对准。
 */
const puppeteer = require('puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = process.cwd();
const OUT = path.join(__dirname, '_scratch', 'round127');
const PORT = 9515;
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
  await pg.setViewport({ width: 1600, height: 1000, deviceScaleFactor: 1 });
  const errs = [];
  pg.on('pageerror', e => errs.push('pageerror: ' + e.message));
  pg.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 2500));

  const st = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, fa = v.flowAction;
    const base = fa.rigs.J1.getWorldPosition(new T.Vector3());
    const camAz = Math.atan2(v.camera.position.z - base.z, v.camera.position.x - base.x) * 180 / Math.PI;
    return { camAz: +camAz.toFixed(3), idleJ1: +(fa.idleJ1 * 180 / Math.PI).toFixed(3), active: fa.active };
  });
  await pg.screenshot({ path: path.join(OUT, 'live_default.png') });

  // 实体照同机位：正面、相机高 1.35 m、距离 3.0 m
  await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, fa = v.flowAction;
    v.toggleLabels(false);
    const base = fa.rigs.J1.getWorldPosition(new T.Vector3());
    const az = 51.0906 * Math.PI / 180;
    v.camera.position.set(base.x + Math.cos(az) * 3.0, base.y + 1.35, base.z + Math.sin(az) * 3.0);
    v.camera.lookAt(base.x, base.y + 1.02, base.z);
    if (v.controls) { v.controls.target.set(base.x, base.y + 1.02, base.z); v.controls.update(); }
  });
  await new Promise(r => setTimeout(r, 1200));
  const st2 = await pg.evaluate(() => +(window.__twin.flowAction.idleJ1 * 180 / Math.PI).toFixed(3));
  await pg.screenshot({ path: path.join(OUT, 'live_photo_cam.png'), clip: { x: 600, y: 10, width: 420, height: 980 } });

  console.log(JSON.stringify({ st, idleJ1AfterCam: st2, errs }, null, 1));
  await b.close();
  srv.close();
})();
