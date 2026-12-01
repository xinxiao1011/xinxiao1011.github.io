/**
 * 第 132 轮取证 A：打开页面（标准机位，不恢复旧机位）→ 截全屏 + 截图近景，
 * 并 dump 待机姿态各关键点的世界坐标 / 方向，用来和实体照逐条对照。
 */
const puppeteer = require('puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = process.cwd();
const OUT = path.join(__dirname, '_scratch', 'round132');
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
  await pg.setViewport({ width: 1600, height: 1000, deviceScaleFactor: 1 });
  const errs = [];
  pg.on('pageerror', e => errs.push('pageerror: ' + e.message));
  pg.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 2500));

  const dump = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, fa = v.flowAction;
    const W = o => o.getWorldPosition(new T.Vector3());
    const q = o => o.getWorldQuaternion(new T.Quaternion());
    const base = W(fa.rigs.J1), j2 = W(fa.rigs.J2), j3 = W(fa.rigs.J3), j4 = W(fa.rigs.J4), j6 = W(fa.rigs.J6);
    const camAz = Math.atan2(v.camera.position.z - base.z, v.camera.position.x - base.x) * 180 / Math.PI;
    const fwd = new T.Vector3(0, 0, 1).applyQuaternion(q(fa.rigs.J6));
    const upper = j3.clone().sub(j2).normalize();
    const fore = j4.clone().sub(j3).normalize();
    const toCam = new T.Vector3(v.camera.position.x - base.x, 0, v.camera.position.z - base.z).normalize();
    return {
      camAz: +camAz.toFixed(3),
      camPos: [+v.camera.position.x.toFixed(2), +v.camera.position.y.toFixed(2), +v.camera.position.z.toFixed(2)],
      target: [+v.controls.target.x.toFixed(2), +v.controls.target.y.toFixed(2), +v.controls.target.z.toFixed(2)],
      poseDeg: {
        j1: +(fa.idleJ1 * 180 / Math.PI).toFixed(3),
      },
      pose: fa.currPose || null,
      base: base.toArray().map(n => +n.toFixed(4)),
      j2: j2.toArray().map(n => +n.toFixed(4)),
      j3: j3.toArray().map(n => +n.toFixed(4)),
      j4: j4.toArray().map(n => +n.toFixed(4)),
      j6: j6.toArray().map(n => +n.toFixed(4)),
      upperDir: upper.toArray().map(n => +n.toFixed(3)),
      foreDir: fore.toArray().map(n => +n.toFixed(3)),
      toolAxis: fwd.toArray().map(n => +n.toFixed(3)),
      toCamDir: toCam.toArray().map(n => +n.toFixed(3)),
      foresAz: +(Math.atan2(fore.z, fore.x) * 180 / Math.PI).toFixed(2),
      upperTiltFromUp: +(Math.acos(Math.max(-1, Math.min(1, upper.y))) * 180 / Math.PI).toFixed(2),
      foreElev: +(Math.asin(Math.max(-1, Math.min(1, fore.y))) * 180 / Math.PI).toFixed(2),
      foreAz: +(Math.atan2(fore.z, fore.x) * 180 / Math.PI).toFixed(2),
      toolElev: +(Math.asin(Math.max(-1, Math.min(1, fwd.y))) * 180 / Math.PI).toFixed(2),
    };
  });
  console.log(JSON.stringify(dump, null, 2));

  await pg.screenshot({ path: path.join(OUT, 'std_full.png') });

  // 近景：对准机械臂本体
  await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, fa = v.flowAction;
    v.toggleLabels(false);
    const c = fa.rigs.J3.getWorldPosition(new T.Vector3());
    v.controls.target.copy(c); v.controls.target.y -= 0.25;
    const az = Math.atan2(v.camera.position.z - c.z, v.camera.position.x - c.x);
    const d = 2.2;
    v.camera.position.set(c.x + Math.cos(az) * d, c.y + 0.55, c.z + Math.sin(az) * d);
    v.controls.update();
  });
  await new Promise(r => setTimeout(r, 700));
  await pg.screenshot({ path: path.join(OUT, 'std_arm.png') });

  console.log('errors:', errs.length ? errs.slice(0, 5) : 'none');
  await b.close(); srv.close();
})().catch(e => { console.error('FAIL', e); process.exit(1); });
