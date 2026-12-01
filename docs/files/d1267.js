/**
 * 第 133 轮：在**当前标准机位**下量「大臂 vs 小臂」在屏幕上的表观夹角。
 * 用户判据是「画面里小臂横平、与大臂成 90°」——这是**投影角**，不是三维角（三维已经是 90.00°）。
 * 输出：相机方位、小臂世界方位、两个关节的屏幕像素坐标、表观夹角、以及扫 j1 的表。
 */
const puppeteer = require('puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = process.cwd();
const OUT = path.join(__dirname, '_scratch', 'round133');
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
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 1800));

  const res = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, fa = v.flowAction;
    const D = r => +(r * 180 / Math.PI).toFixed(2);
    const W = o => o.getWorldPosition(new T.Vector3());
    const cam = v.camera, W0 = window.innerWidth, H0 = window.innerHeight;
    const toPx = p => {
      const q = p.clone().project(cam);
      return [(q.x + 1) / 2 * W0, (1 - q.y) / 2 * H0];
    };
    const base = W(fa.rigs.J1);
    const camAz = Math.atan2(cam.position.z - base.z, cam.position.x - base.x);

    const measure = () => {
      v.root.updateMatrixWorld(true);
      const p2 = W(fa.rigs.J2), p3 = W(fa.rigs.J3), p4 = W(fa.rigs.J4), p6 = W(fa.rigs.J6);
      const upper = p3.clone().sub(p2);
      const fore = p4.clone().sub(p3);
      const foreH = Math.hypot(fore.x, fore.z);
      const thetaDeg = D(Math.atan2(fore.z, fore.x));         // 小臂水平方位
      const elevDeg = D(Math.atan2(fore.y, foreH));            // 小臂三维仰角
      const upperTilt = D(Math.acos(Math.min(1, Math.abs(upper.clone().normalize().y))));
      const S2 = toPx(p2), S3 = toPx(p3), S4 = toPx(p4), S6 = toPx(p6);
      const ax = S2[0] - S3[0], ay = S2[1] - S3[1];            // 肘 -> 肩（屏幕上大臂方向，朝下）
      const fx = S4[0] - S3[0], fy = S4[1] - S3[1];            // 肘 -> 腕（小臂）
      const ang = D(Math.acos((ax * fx + ay * fy) / (Math.hypot(ax, ay) * Math.hypot(fx, fy) || 1)));
      return {
        j1: D(fa.idleJ1), thetaDeg, elevDeg, upperTilt,
        px: { j2: S2.map(n => +n.toFixed(1)), j3: S3.map(n => +n.toFixed(1)), j4: S4.map(n => +n.toFixed(1)), j6: S6.map(n => +n.toFixed(1)) },
        screenUpperLen: +Math.hypot(ax, ay).toFixed(1),
        screenForeLen: +Math.hypot(fx, fy).toFixed(1),
        forearmScreenTiltFromLevel: +D(Math.atan2(-fy, Math.abs(fx))).toFixed(2),  // 正=屏幕上翘
        apparentAngle: +ang.toFixed(2),                          // 180 表示小臂与「向下的大臂」反向=水平
        apparentFromVertical: +(180 - ang).toFixed(2),           // 以「向上的大臂」为 0，小臂偏出多少
      };
    };

    const first = measure();
    const camInfo = {
      pos: [cam.position.x, cam.position.y, cam.position.z].map(n => +n.toFixed(3)),
      target: [v.controls.target.x, v.controls.target.y, v.controls.target.z].map(n => +n.toFixed(3)),
      camAz: D(camAz), camElev: D(Math.asin((cam.position.y - v.controls.target.y) / cam.position.distanceTo(v.controls.target))),
      fov: cam.fov,
    };

    // 扫 j1：看表观夹角怎么变（相机不动）
    const sweep = [];
    for (let d = -180; d < 180; d += 5) {
      const p = { j1: d * Math.PI / 180, j2: fa.idlePose.j2, j3: fa.idlePose.j3, j5: fa.idlePose.j5 };
      fa.setPose(p);
      const m = measure();
      sweep.push({ j1: d, app: m.apparentFromVertical, tilt: m.forearmScreenTiltFromLevel, len: m.screenForeLen });
    }
    fa.setPose(fa.idlePose);
    return { camInfo, first, sweep };
  });

  console.log(JSON.stringify(res.camInfo, null, 1));
  console.log('--- first ---');
  console.log(JSON.stringify(res.first, null, 1));
  console.log('--- sweep (j1, 相对竖直的偏角, 小臂屏幕倾角, 小臂屏幕长) ---');
  for (const r of res.sweep) console.log([r.j1, r.app, r.tilt, r.len].join('\t'));

  await pg.screenshot({ path: path.join(OUT, 'std.png') });
  await b.close();
  srv.close();
})().catch(e => { console.error(e); process.exit(1); });
