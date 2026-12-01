/**
 * 第 127 轮取证：待机时「小臂指着镜头」（实体图的标准）对应的 J1 是多少？
 *
 * 实体图判据：大臂竖直、小臂沿视线方向指出去 → 画面上小臂几乎缩成一段（强透视缩短），
 *             整条臂读作「竖直的一摞」，肘部叉口正对着人。
 * 与第 126 轮的区别：126 轮要的是「小臂横躺、L 形面正对镜头」（方位 = 相机方位 ∓90°），
 *             屏幕上小臂是全长横着的 —— 与实体图不符，本轮反转为「方位 = 相机方位」。
 *
 * 做法：J1 是绕世界 +Y 的纯旋转，小臂方位与 J1 线性（斜率 −1），量一次斜率后直接反解。
 *       两个候选都出图：朝镜头 / 背镜头，肉眼比对实体图定一个。
 */
const puppeteer = require('puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = process.cwd();
const OUT = path.join(__dirname, '_scratch', 'round127');
const PORT = 9511;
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
  await pg.setViewport({ width: 1500, height: 900, deviceScaleFactor: 1 });
  const errs = [];
  pg.on('pageerror', e => errs.push('pageerror: ' + e.message));
  const logs = [];
  pg.on('console', m => { if (m.type() === 'error') logs.push('console: ' + m.text()); });
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 1800));

  // 现状：默认机位、代码自带待机位
  const now = await pg.evaluate(() => {
    const T = window.__THREE, v = window.__twin, fa = v.flowAction;
    const cam = v.camera, base = fa.rigs.J1.getWorldPosition(new T.Vector3());
    const camAz = Math.atan2(cam.position.z - base.z, cam.position.x - base.x) * 180 / Math.PI;
    const q = fa.rigs.J1.quaternion;
    const j1 = Math.atan2(2 * q.w * q.y, 1 - 2 * q.y * q.y) * 180 / Math.PI;
    const p3 = fa.rigs.J3.getWorldPosition(new T.Vector3());
    const p5 = fa.rigs.J5.getWorldPosition(new T.Vector3());
    const az = Math.atan2(p5.z - p3.z, p5.x - p3.x) * 180 / Math.PI;
    return { camAz: +camAz.toFixed(3), j1: +j1.toFixed(3), foreAz: +az.toFixed(3), autoAim: fa.autoAim };
  });
  await pg.screenshot({ path: path.join(OUT, 'now_default.png') });

  const res = await pg.evaluate(() => {
    const T = window.__THREE, v = window.__twin, fa = v.flowAction;
    fa.autoAim = false;                       // 定格，免得渲染循环把 j1 抢回去
    const cam = v.camera, base = fa.rigs.J1.getWorldPosition(new T.Vector3());
    const toCam = new T.Vector3(cam.position.x - base.x, 0, cam.position.z - base.z);
    const camAz = Math.atan2(toCam.z, toCam.x) * 180 / Math.PI;
    const view3 = new T.Vector3(-toCam.x, base.y - cam.position.y, -toCam.z).normalize();
    const viewH = new T.Vector3(-toCam.x, 0, -toCam.z).normalize();

    const fore = (j1) => {
      fa.setPose({ j1, j2: 0, j3: 0, j5: Math.PI / 2 });
      v.root.updateMatrixWorld(true);
      const p3 = fa.rigs.J3.getWorldPosition(new T.Vector3());
      const p5 = fa.rigs.J5.getWorldPosition(new T.Vector3());
      const p6 = fa.rigs.J6.getWorldPosition(new T.Vector3());
      const d = new T.Vector3(p5.x - p3.x, 0, p5.z - p3.z).normalize();
      return {
        az: Math.atan2(d.z, d.x) * 180 / Math.PI,
        dir: d,
        wrist: [p6.x - base.x, p6.y - base.y, p6.z - base.z],
      };
    };
    const a0 = fore(0), a1 = fore(1);
    const slope = a1.az - a0.az;              // 应为 −57.2958（deg / rad）
    const wrap = x => { while (x > 180) x -= 360; while (x < -180) x += 360; return x; };

    const j1For = (azTarget) => (wrap(azTarget - a0.az)) / slope;

    // 候选 A：小臂方位 = 相机方位（指向镜头）
    // 候选 B：小臂方位 = 相机方位 + 180（背离镜头）
    const cands = [
      { key: 'toCam', az: camAz, j1: j1For(camAz) },
      { key: 'awayCam', az: camAz + 180, j1: j1For(camAz + 180) },
    ].map(c => {
      const f = fore(c.j1);
      const dir = f.dir;
      return {
        key: c.key,
        j1Deg: +(c.j1 * 180 / Math.PI).toFixed(4),
        foreAz: +wrap(f.az).toFixed(3),
        dot3: +dir.dot(view3).toFixed(5),      // +1 = 正指镜头，−1 = 正背镜头
        dotH: +dir.dot(viewH).toFixed(5),
        wrist: f.wrist.map(x => +x.toFixed(4)),
      };
    });

    return { camAz: +camAz.toFixed(4), slope: +slope.toFixed(4), cands };
  });

  // 出图：两个候选 + 中间 90° 位置（对照）
  for (const c of res.cands) {
    await pg.evaluate((j1deg) => {
      const fa = window.__twin.flowAction;
      fa.setPose({ j1: j1deg * Math.PI / 180, j2: 0, j3: 0, j5: Math.PI / 2 });
    }, c.j1Deg);
    await new Promise(r => setTimeout(r, 260));
    await pg.screenshot({ path: path.join(OUT, `idle_${c.key}.png`) });
  }

  // 近景（只取机械臂所在区域）便于和实体照对比
  await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, fa = v.flowAction;
    const b = fa.rigs.J1.getWorldPosition(new T.Vector3());
    const cam = v.camera;
    const dir = new T.Vector3(cam.position.x - b.x, 0, cam.position.z - b.z).normalize();
    cam.position.set(b.x + dir.x * 4.2, b.y + 1.9, b.z + dir.z * 4.2);
    cam.lookAt(b.x, b.y + 1.15, b.z);
    v.controls && v.controls.target.set(b.x, b.y + 1.15, b.z);
    v.controls && v.controls.update();
  });
  for (const c of res.cands) {
    await pg.evaluate((j1deg) => {
      window.__twin.flowAction.setPose({ j1: j1deg * Math.PI / 180, j2: 0, j3: 0, j5: Math.PI / 2 });
    }, c.j1Deg);
    await new Promise(r => setTimeout(r, 260));
    await pg.screenshot({ path: path.join(OUT, `close_${c.key}.png`) });
  }

  console.log(JSON.stringify({ now, ...res, errs, logs }, null, 1));
  await b.close();
  srv.close();
})();
