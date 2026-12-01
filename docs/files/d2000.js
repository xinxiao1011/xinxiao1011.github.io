/**
 * 第 128 轮验证：待机朝向是否**定死**（拖视角时机械臂不动）。
 *   ① 载入后读数：idleJ1、autoAim、相机方位；
 *   ② 依次把相机拖到 4 个方位（等价于用户拖动），每次只动相机；
 *      断言 j1 完全不变（|Δ| < 0.001°）、机械臂世界坐标不动；
 *   ③ 各出一张图，肉眼看「同一台机器、只是换了个角度」。
 */
const puppeteer = require('puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = process.cwd();
const OUT = path.join(__dirname, '_scratch', 'round128');
const PORT = 9521;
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
  await new Promise(r => setTimeout(r, 1200));

  const read = () => pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, fa = v.flowAction;
    const base = fa.rigs.J1.getWorldPosition(new T.Vector3());
    const q = fa.rigs.J1.quaternion;
    const j1 = Math.atan2(2 * q.w * q.y, 1 - 2 * q.y * q.y) * 180 / Math.PI;
    const p6 = fa.rigs.J6.getWorldPosition(new T.Vector3());
    const camAz = Math.atan2(v.camera.position.z - base.z, v.camera.position.x - base.x) * 180 / Math.PI;
    return {
      camAz: +camAz.toFixed(2),
      j1: +j1.toFixed(4),
      idleJ1: +(fa.idleJ1 * 180 / Math.PI).toFixed(4),
      autoAim: fa.autoAim,
      J6: [+p6.x.toFixed(4), +p6.y.toFixed(4), +p6.z.toFixed(4)],
    };
  });

  const first = await read();
  const rows = [first];
  await pg.screenshot({ path: path.join(OUT, 'fixed_00.png') });

  for (const az of [120, 180, 300]) {
    await pg.evaluate((a) => {
      const v = window.__twin, T = window.__THREE, fa = v.flowAction;
      const base = fa.rigs.J1.getWorldPosition(new T.Vector3());
      const r = Math.PI * a / 180;
      const dist = Math.hypot(v.camera.position.x - base.x, v.camera.position.z - base.z);
      v.camera.position.set(base.x + Math.cos(r) * dist, v.camera.position.y, base.z + Math.sin(r) * dist);
      v.camera.lookAt(base.x, base.y + 0.9, base.z);
      if (v.controls) { v.controls.target.set(base.x, base.y + 0.9, base.z); v.controls.update(); }
    }, az);
    await new Promise(r => setTimeout(r, 900));   // 给足时间：如果还在「跟转」，这段时间足够转 80°
    rows.push(await read());
    await pg.screenshot({ path: path.join(OUT, `fixed_${az}.png`) });
  }

  const j1s = rows.map(r => r.j1);
  const spread = Math.max(...j1s) - Math.min(...j1s);
  const j6same = rows.every(r => r.J6.join() === rows[0].J6.join());
  console.log(JSON.stringify({ rows, spread: +spread.toFixed(6), j6same, errs, ok: spread < 0.001 }, null, 1));
  await b.close();
  srv.close();
})();
