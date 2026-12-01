/**
 * 第 126 轮验证：待机姿态是否在任意观察方位下都「L 形正对镜头」
 *   对 4 个方位（51°/120°/180°/300°）分别：
 *     ① 把相机摆过去，等机械臂跟过来；
 *     ② 量 j1、小臂方位、L 形法线与相机方位之差、小臂与视线的点积；
 *     ③ 出图。
 * 判据：法线偏差 ≈ 0°、点积 ≈ 0、小臂方位 = 相机方位 − 90°、j1 = 180° − 相机方位。
 */
const puppeteer = require('puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = process.cwd();
const OUT = path.join(__dirname, '_docs');
const PORT = 9507;
const MIME = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css',
  '.glb': 'model/gltf-binary', '.wasm': 'application/wasm',
  '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml',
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
  await pg.setViewport({ width: 1700, height: 1000, deviceScaleFactor: 1 });
  const errs = [];
  pg.on('pageerror', e => errs.push('pageerror: ' + e.message));
  pg.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 1500));

  const initial = await pg.evaluate(() => {
    const q = window.__twin.flowAction.rigs.J1.quaternion;
    return {
      j1: +(Math.atan2(2 * q.w * q.y, 1 - 2 * q.y * q.y) * 180 / Math.PI).toFixed(2),
      camAz: (() => {
        const T = window.__THREE, fa = window.__twin.flowAction, c = window.__twin.camera;
        const b = fa.rigs.J1.getWorldPosition(new T.Vector3());
        return +(Math.atan2(c.position.z - b.z, c.position.x - b.x) * 180 / Math.PI).toFixed(2);
      })(),
    };
  });
  console.log(`① 默认机位：相机方位 ${initial.camAz}° → 待机 J1 = ${initial.j1}°（应为 128.91°）`);

  for (const az of [120, 180, 300, 51]) {
    await pg.evaluate((azDeg) => {
      const T = window.__THREE, v = window.__twin, fa = v.flowAction;
      const base = fa.rigs.J1.getWorldPosition(new T.Vector3());
      const a = azDeg * Math.PI / 180, elev = 10 * Math.PI / 180, dist = 2.9;
      v.controls.target.set(base.x, base.y + 1.72, base.z);
      v.camera.position.set(base.x + Math.cos(a) * Math.cos(elev) * dist, base.y + 1.72 + Math.sin(elev) * dist, base.z + Math.sin(a) * Math.cos(elev) * dist);
      v.controls.update();
    }, az);
    await new Promise(r => setTimeout(r, 4200));       // 90°/s 跟随，最多等 4.2 s

    const m = await pg.evaluate(() => {
      const T = window.__THREE, v = window.__twin, fa = v.flowAction, D = 180 / Math.PI;
      const wrap = x => { while (x > 180) x -= 360; while (x < -180) x += 360; return x; };
      const base = fa.rigs.J1.getWorldPosition(new T.Vector3());
      const cam = v.camera.position;
      const q = fa.rigs.J1.quaternion;
      const j1 = Math.atan2(2 * q.w * q.y, 1 - 2 * q.y * q.y) * D;
      const camAz = Math.atan2(cam.z - base.z, cam.x - base.x) * D;
      const view3 = new T.Vector3(base.x - cam.x, base.y - cam.y, base.z - cam.z).normalize();
      const p3 = fa.rigs.J3.getWorldPosition(new T.Vector3());
      const p4 = fa.rigs.J4.getWorldPosition(new T.Vector3());
      const fore = new T.Vector3(p4.x - p3.x, p4.y - p3.y, p4.z - p3.z).normalize();
      const tool = new T.Vector3().subVectors(fa.rigs.J6.getWorldPosition(new T.Vector3()), fa.rigs.J5.getWorldPosition(new T.Vector3())).normalize();
      const nrm = new T.Vector3().crossVectors(fore, tool).normalize();
      const nrmAz = Math.atan2(nrm.z, nrm.x) * D;
      // 屏幕右向 / 上向的点积（判断小臂是不是横躺在画面里）
      const right = new T.Vector3().crossVectors(view3, new T.Vector3(0, 1, 0)).normalize();
      return {
        camAz: +camAz.toFixed(2), j1: +j1.toFixed(2),
        foreAz: +wrap(Math.atan2(fore.z, fore.x) * D).toFixed(2),
        nrmErr: +Math.min(Math.abs(wrap(nrmAz - camAz)), Math.abs(wrap(nrmAz - camAz - 180))).toFixed(2),
        dot3: +fore.dot(view3).toFixed(4),
        dotRight: +fore.dot(right).toFixed(3),
        expectJ1: +(180 - camAz).toFixed(2),
      };
    });
    console.log(`② 相机 ${m.camAz}° → J1 ${m.j1}°（应 ${m.expectJ1}°）| 小臂方位 ${m.foreAz}° | 法线偏差 ${m.nrmErr}° | 小臂·视线 ${m.dot3} | 小臂·屏幕右向 ${m.dotRight}`);
    const clip = await pg.evaluate(() => {
      const c = document.querySelector('canvas').getBoundingClientRect();
      return { x: Math.round(c.x), y: Math.round(c.y), width: Math.round(c.width), height: Math.round(c.height) };
    });
    await pg.screenshot({ path: path.join(OUT, `aim_${az}.png`), clip });
  }

  console.log('页面错误：' + (errs.length ? errs.slice(0, 4).join(' | ') : '无'));
  await b.close();
  srv.close();
})();
