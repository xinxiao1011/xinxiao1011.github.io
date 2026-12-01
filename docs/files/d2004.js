/**
 * 复核「小臂 + 腕部 90° 弯折面正对屏幕」的待机姿态：
 *   ① 上电 j1 是否 = 128.909°，小臂方位 = 相机方位 − 90°；
 *   ② 小臂方向与完整视线的点积（应为 0）、与屏幕右向的点积（应为 ±1，说明横躺在画面里）；
 *   ③ L 形平面的法线（小臂方位 + 90°）与相机方位之差（应为 0）；
 *   ④ 出图：默认机位整屏 + 只留 3D 的裁切图 + 与上一版（102°）同机位对比。
 */
const puppeteer = require('puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = process.cwd();
const OUT = path.join(__dirname, '_docs');
const PORT = 9493;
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
  await pg.setViewport({ width: 1500, height: 900, deviceScaleFactor: 1.3 });
  const errs = [];
  pg.on('pageerror', e => errs.push('pageerror: ' + e.message));
  pg.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 1800));

  const m = await pg.evaluate(() => {
    const T = window.__THREE, v = window.__twin, fa = v.flowAction;
    const cam = v.camera, base = fa.rigs.J1.getWorldPosition(new T.Vector3());
    const D = 180 / Math.PI;
    const wrap = x => { while (x > 180) x -= 360; while (x < -180) x += 360; return x; };

    const j1 = Math.atan2(2 * fa.rigs.J1.quaternion.w * fa.rigs.J1.quaternion.y,
      1 - 2 * fa.rigs.J1.quaternion.y * fa.rigs.J1.quaternion.y) * D;

    const p3 = fa.rigs.J3.getWorldPosition(new T.Vector3());
    const p5 = fa.rigs.J5.getWorldPosition(new T.Vector3());
    const p6 = fa.rigs.J6.getWorldPosition(new T.Vector3());
    const fore = new T.Vector3(p5.x - p3.x, 0, p5.z - p3.z).normalize();
    const foreAz = Math.atan2(fore.z, fore.x) * D;

    const view3 = new T.Vector3(base.x - cam.position.x, base.y - cam.position.y, base.z - cam.position.z).normalize();
    const viewH = new T.Vector3(base.x - cam.position.x, 0, base.z - cam.position.z).normalize();
    const right = new T.Vector3().crossVectors(view3, new T.Vector3(0, 1, 0)).normalize();
    const camAz = Math.atan2(cam.position.z - base.z, cam.position.x - base.x) * D;

    // L 形平面法线：小臂方向 × 竖直轴（指向上）= 法线
    const up = new T.Vector3(0, 1, 0);
    const nrm = new T.Vector3().crossVectors(fore, up).normalize();
    const nrmAz = Math.atan2(nrm.z, nrm.x) * D;

    // 工具轴（法兰朝向）：J5 → J6 的竖直分量
    const toolAxis = new T.Vector3(p6.x - p5.x, p6.y - p5.y, p6.z - p5.z).normalize();

    return {
      j1: +j1.toFixed(4),
      camAz: +camAz.toFixed(4),
      foreAz: +wrap(foreAz).toFixed(4),
      expectForeAz: +wrap(camAz - 90).toFixed(4),
      nrmAz: +wrap(nrmAz).toFixed(4),
      expectNrmAz: +camAz.toFixed(4),
      nrmErr: +Math.abs(wrap(nrmAz - camAz)).toFixed(5),
      dotView3: +fore.dot(view3).toFixed(6),
      dotRight: +fore.dot(right).toFixed(5),
      foreLevel: +fore.y.toFixed(6),
      toolVertical: +Math.abs(toolAxis.y).toFixed(5),
      toolTiltDeg: +(Math.acos(Math.min(1, Math.abs(toolAxis.y))) * D).toFixed(3),
      wrist: [+p6.x.toFixed(3), +p6.y.toFixed(3), +p6.z.toFixed(3)],
    };
  });
  console.log('① 上电 J1 = ' + m.j1 + '°');
  console.log('② 相机方位 ' + m.camAz + '° | 小臂方位 ' + m.foreAz + '°（应为 ' + m.expectForeAz + '°）');
  console.log('③ L 形法线方位 ' + m.nrmAz + '°（应 = 相机方位 ' + m.expectNrmAz + '°）→ 偏 ' + m.nrmErr + '°');
  console.log('④ 小臂·完整视线 点积 ' + m.dotView3 + '（0 = 完全垂直，屏幕上呈现真实长度）');
  console.log('   小臂·屏幕右向 点积 ' + m.dotRight + '（±1 = 水平横躺在画面里）');
  console.log('   小臂水平分量 y = ' + m.foreLevel + ' | 工具轴竖直偏差 ' + m.toolTiltDeg + '°');
  console.log('   腕部世界坐标 ' + JSON.stringify(m.wrist));

  await pg.screenshot({ path: path.join(OUT, 'square_full.png') });

  // 只裁 3D 区域
  const clip = await pg.evaluate(() => {
    const c = document.querySelector('canvas').getBoundingClientRect();
    return { x: Math.round(c.x), y: Math.round(c.y), width: Math.round(c.width), height: Math.round(c.height) };
  });
  await pg.screenshot({ path: path.join(OUT, 'square_canvas.png'), clip });

  // 上一版（102°）同机位
  await pg.evaluate(() => {
    const fa = window.__twin.flowAction;
    fa.setPose({ j1: 128.909443 * Math.PI / 180 - 26.909443 * Math.PI / 180, j2: 0, j3: 0, j5: Math.PI / 2 });
    window.__twin.root.updateMatrixWorld(true);
  });
  await new Promise(r => setTimeout(r, 400));
  await pg.screenshot({ path: path.join(OUT, 'square_prev_canvas.png'), clip });

  // 再回新版拍一张放大图（看弯折面）
  await pg.evaluate(() => {
    const T = window.__THREE, v = window.__twin, fa = v.flowAction;
    fa.setPose({ j1: 128.909443 * Math.PI / 180, j2: 0, j3: 0, j5: Math.PI / 2 });
    v.root.updateMatrixWorld(true);
    const p3 = fa.rigs.J3.getWorldPosition(new T.Vector3());
    const bb = new T.Box3();
    fa.rigs.J2.traverse(o => { if (o.isMesh) bb.expandByObject(o); });
    const c = bb.getCenter(new T.Vector3());
    v.controls.target.copy(c);
    const dir = v.camera.position.clone().sub(v.controls.target).normalize();
    v.camera.position.copy(c).addScaledVector(dir, bb.getSize(new T.Vector3()).length() * 1.15);
    v.controls.update();
  });
  await new Promise(r => setTimeout(r, 500));
  await pg.screenshot({ path: path.join(OUT, 'square_zoom_canvas.png'), clip });

  console.log('页面错误：' + (errs.length ? errs.slice(0, 5).join(' | ') : '无'));
  await b.close();
  srv.close();
})();
