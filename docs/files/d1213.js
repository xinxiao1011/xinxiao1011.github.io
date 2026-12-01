/**
 * 精确解算「小臂 + 腕部 90° 弯折平面正对屏幕」所需的 J1 角。
 *
 * 判据（几何上唯一）：
 *   小臂是水平的，腕部工具轴是竖直的 → 二者构成的 L 形平面是一个**竖直平面**，
 *   其法线就是小臂的水平方位 +90°。要这个平面「正对屏幕」，法线必须与相机的水平视线重合，
 *   即  小臂水平方位 = 相机水平方位 − 90°（取屏幕右侧那支）。
 *   此时小臂同时垂直于「水平视线」和「竖直轴」→ 垂直于完整视线 → 屏幕上呈现真实长度、
 *   水平横躺在画面里，L 形完全正对观众。
 *
 * 因为 J1 是绕世界 +Y 的纯旋转，小臂方位与 J1 是**线性**关系，量一次斜率即可精确反解。
 */
const puppeteer = require('puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = process.cwd();
const PORT = 9491;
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

const D = 180 / Math.PI;

(async () => {
  await new Promise(r => srv.listen(PORT, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new',
    args: ['--no-sandbox', '--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'],
  });
  const pg = await b.newPage();
  await pg.setViewport({ width: 1500, height: 900, deviceScaleFactor: 1 });
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 1500));

  const out = await pg.evaluate(() => {
    const T = window.__THREE, v = window.__twin, fa = v.flowAction;
    const cam = v.camera, base = fa.rigs.J1.getWorldPosition(new T.Vector3());

    // 相机水平方位（底座 → 相机）
    const toCam = new T.Vector3(cam.position.x - base.x, 0, cam.position.z - base.z);
    const camAz = Math.atan2(toCam.z, toCam.x) * 180 / Math.PI;
    const camDist = toCam.length();

    // 视线（水平 + 完整）
    const viewH = new T.Vector3(base.x - cam.position.x, 0, base.z - cam.position.z).normalize();
    const view3 = new T.Vector3(base.x - cam.position.x, base.y - cam.position.y, base.z - cam.position.z).normalize();

    // 小臂方向：J3（肘）→ J5（腕）。取 j1=solve 变量，j2=j3=0（大臂竖直、小臂水平）
    const fore = (j1) => {
      fa.setPose({ j1, j2: 0, j3: 0, j5: Math.PI / 2 });
      v.root.updateMatrixWorld(true);
      const p3 = fa.rigs.J3.getWorldPosition(new T.Vector3());
      const p5 = fa.rigs.J5.getWorldPosition(new T.Vector3());
      const p6 = fa.rigs.J6.getWorldPosition(new T.Vector3());
      const d = new T.Vector3(p5.x - p3.x, 0, p5.z - p3.z).normalize();
      return {
        az: Math.atan2(d.z, d.x) * 180 / Math.PI,
        dir: [d.x, d.y, d.z],
        ws: [p3, p5, p6].map(p => [+p.x.toFixed(4), +p.y.toFixed(4), +p.z.toFixed(4)]),
        lenJ3J5: p3.distanceTo(p5),
        wristR: Math.hypot(p6.x - base.x, p6.z - base.z),
        wristY: p6.y,
      };
    };

    // 量斜率：J1 变 1 rad，方位变多少（应为 −1 rad）
    const a0 = fore(0.0), a1 = fore(1.0);
    let dAz = a1.az - a0.az;
    while (dAz > 180) dAz -= 360;
    while (dAz < -180) dAz += 360;
    const slope = dAz;                       // deg / rad

    // 目标：小臂方位 = 相机方位 − 90°（屏幕右侧支）；另一支 = +90°
    const azRight = camAz - 90, azLeft = camAz + 90;
    let target = azRight;                    // 保持当前「朝画面右」的一侧
    // 从当前待机位出发走最近的一支
    const cur = fore(fa.rigs ? 0.2098 + Math.PI / 2 : 0).az;
    const wrap = x => { while (x > 180) x -= 360; while (x < -180) x += 360; return x; };
    if (Math.abs(wrap(azRight - cur)) > Math.abs(wrap(azLeft - cur))) target = azLeft;

    // 反解 j1（rad）：Δj1 = Δaz / slope，slope 单位是 deg/rad
    const j1 = (target - a0.az) / slope;

    // 复核：在解出的 j1 上量实际方位与垂直度
    const chk = fore(j1);
    const dir = new T.Vector3(chk.dir[0], chk.dir[1], chk.dir[2]);
    const dotH = dir.dot(viewH);
    const dot3 = dir.dot(view3);

    return {
      cam: cam.position.toArray().map(x => +x.toFixed(4)),
      camAz: +camAz.toFixed(6), camDist: +camDist.toFixed(3),
      base: base.toArray().map(x => +x.toFixed(4)),
      slope: +slope.toFixed(6),
      curIdleAz: +wrap(cur).toFixed(3),
      azRight: +azRight.toFixed(3), azLeft: +azLeft.toFixed(3),
      target: +target.toFixed(6),
      j1Deg: +(j1 * 180 / Math.PI).toFixed(6),
      doneAz: +wrap(chk.az).toFixed(4),
      dotH: +dotH.toFixed(5),          // 应 ≈ 0：小臂 ⟂ 水平视线
      dot3: +dot3.toFixed(5),          // 应 ≈ 0：小臂 ⟂ 完整视线
      lenJ3J5: +chk.lenJ3J5.toFixed(4),
      wristR: +chk.wristR.toFixed(4), wristY: +chk.wristY.toFixed(4),
      pts: chk.ws,
    };
  });

  console.log(JSON.stringify(out, null, 1));
  await b.close();
  srv.close();
})();
