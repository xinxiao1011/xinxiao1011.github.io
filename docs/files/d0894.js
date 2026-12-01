/**
 * 第 131 轮：把「看起来正不正」量化。
 * 对每个相机方位，投影肘、腕、法兰中心，算：
 *   - 屏幕 x 偏移（腕相对肘，正值 = 偏右）
 *   - 肘→腕在屏幕上的倾角（0° = 竖直向上，正是「小臂缩成一段、呈竖直一摞」）
 *   - 小臂在屏幕上的长度 / 真实长度（1 = 全长横躺，0 = 完全指向镜头）
 */
const puppeteer = require('puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = process.cwd();
const PORT = 9553;
const MIME = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css',
  '.glb': 'model/gltf-binary', '.wasm': 'application/wasm', '.json': 'application/json',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.hdr': 'application/octet-stream',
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
  await new Promise(r => srv.listen(PORT, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new',
    args: ['--no-sandbox', '--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'],
  });
  const pg = await b.newPage();
  await pg.setViewport({ width: 800, height: 900, deviceScaleFactor: 1 });
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 1200));

  const rows = await pg.evaluate(() => {
    const T = window.__THREE, v = window.__twin, fa = v.flowAction;
    fa.autoAim = false; fa.snapIdleTo = () => false; v._autoFrame = false;
    v.root.updateMatrixWorld(true);
    const base = fa.rigs.J1.getWorldPosition(new T.Vector3());
    const P = {
      j1: fa.rigs.J1.getWorldPosition(new T.Vector3()),
      j3: fa.rigs.J3.getWorldPosition(new T.Vector3()),
      j5: fa.rigs.J5.getWorldPosition(new T.Vector3()),
      fl: v.root.getObjectByName('机械臂_法兰01'),
      grip: v.root.getObjectByName('补_夹爪_蓝色本体'),
    };
    const flP = P.fl ? P.fl.getWorldPosition(new T.Vector3()) : P.j5.clone();
    const azF = Math.atan2(P.j5.z - P.j3.z, P.j5.x - P.j3.x) * 180 / Math.PI;
    const out = [];
    for (let az = 0; az < 360; az += 10) {
      const a = az * Math.PI / 180, e = 20 * Math.PI / 180, R = 3.3;
      const target = new T.Vector3(base.x, base.y + 1.55, base.z);
      v.camera.position.set(base.x + R * Math.cos(e) * Math.cos(a), base.y + 1.55 + R * Math.sin(e), base.z + R * Math.cos(e) * Math.sin(a));
      v.camera.lookAt(target); v.camera.updateMatrixWorld(true);
      const p3 = P.j3.clone().project(v.camera);
      const p5 = P.j5.clone().project(v.camera);
      const pf = flP.clone().project(v.camera);
      const dx = (p5.x - p3.x) * 400, dy = (p5.y - p3.y) * 450;
      const lenScreen = Math.hypot(dx, dy);
      const len3d = P.j3.distanceTo(P.j5);
      out.push({
        az,
        elbowToWrist_deg: +(Math.atan2(dx, dy) * 180 / Math.PI).toFixed(1),  // 0 = 腕在肘正上方
        lenRatio: +(lenScreen / (len3d / 3.3 * 450)).toFixed(2),             // ~0 = 指向镜头
        wristDX: +dx.toFixed(0),
        rel: +((az - azF + 540) % 360 - 180).toFixed(1),                     // 相机方位 − 小臂方位
      });
    }
    return { azF: +azF.toFixed(3), base: [+base.x.toFixed(3), +base.y.toFixed(3), +base.z.toFixed(3)], out };
  });
  console.log('forearm azimuth =', rows.azF);
  console.log('rel(相机−小臂)  |  肘→腕屏幕倾角  |  屏幕长度比  |  腕屏幕x偏移');
  for (const r of rows.out) {
    console.log(String(r.rel).padStart(6), '|', String(r.elbowToWrist_deg).padStart(6), '|', String(r.lenRatio).padStart(5), '|', String(r.wristDX).padStart(5));
  }
  await b.close(); srv.close();
})();
