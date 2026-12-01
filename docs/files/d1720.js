/**
 * 第 133 轮：出两张候选对照图 + 一张「目标解」，判断用户截图到底是「臂转了」还是「相机转了」。
 *  c1：标准机位 + 当前姿态（j1 = 41.34，小臂应缩成短桩）
 *  c2：标准机位 + 小臂横平解（j1 = −51.5，小臂朝左、屏幕上严格水平）
 *  c3：相机方位 −40° + 当前姿态（若用户是拖了视角，这张才该像他的截图）
 * 每张都印出小臂屏幕倾角/长度/表观角，便于数值对齐。
 */
const puppeteer = require('puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = process.cwd();
const OUT = path.join(__dirname, '_scratch', 'round133');
const PORT = 9534;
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
  await pg.setViewport({ width: 760, height: 760, deviceScaleFactor: 1 });
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 1600));

  await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, fa = v.flowAction;
    window.__shoot = (opt) => {
      const D = r => +(r * 180 / Math.PI).toFixed(2);
      const W = o => o.getWorldPosition(new T.Vector3());
      const cam = v.camera, W0 = window.innerWidth, H0 = window.innerHeight;
      const px = p => { const q = p.clone().project(cam); return [(q.x + 1) / 2 * W0, (1 - q.y) / 2 * H0]; };

      v.toggleLabels(false);
      if (opt.j1 !== undefined) fa.setPose({ j1: opt.j1 * Math.PI / 180, j2: fa.idlePose.j2, j3: fa.idlePose.j3, j5: fa.idlePose.j5 });
      v.root.updateMatrixWorld(true);

      const base = W(fa.rigs.J1);
      if (opt.A !== undefined) {
        const a = opt.A * Math.PI / 180, R = opt.R, e = opt.elev * Math.PI / 180;
        const tgt = new T.Vector3(base.x, base.y + opt.h, base.z);
        cam.position.set(tgt.x + R * Math.cos(a) * Math.cos(e), tgt.y + R * Math.sin(e), tgt.z + R * Math.sin(a) * Math.cos(e));
        v.controls.target.copy(tgt);
        v.controls.update();
        cam.updateMatrixWorld(true);
      }
      const p2 = px(W(fa.rigs.J2)), p3 = px(W(fa.rigs.J3)), p4 = px(W(fa.rigs.J4));
      const ax = p2[0] - p3[0], ay = p2[1] - p3[1], fx = p4[0] - p3[0], fy = p4[1] - p3[1];
      const ang = D(Math.acos((ax * fx + ay * fy) / (Math.hypot(ax, ay) * Math.hypot(fx, fy))));
      return {
        j1: D(fa.idleJ1), armH: +Math.hypot(ax, ay).toFixed(1),
        foreLen: +Math.hypot(fx, fy).toFixed(1),
        tilt: +D(Math.atan2(-fy, Math.abs(fx))).toFixed(2),
        apparent: +(180 - ang).toFixed(2),
        foreDir: fx < 0 ? 'left' : 'right',
      };
    };
  });

  await pg.evaluate(() => { document.querySelectorAll('.hud, .panel, .toolbar, .rail, #hud, #side, header, footer').forEach(e => e.style.visibility = 'hidden'); document.body.classList.add('shot-mode'); });
  const shots = [
    { tag: 'c1_stdCur', A: 51.546, R: 3.2, elev: 25.81, h: 1.35, j1: 41.34 },
    { tag: 'c2_stdLevel', A: 51.546, R: 3.2, elev: 25.81, h: 1.35, j1: -51.5 },
    { tag: 'c3_camMinus40', A: -40, R: 3.2, elev: 25.81, h: 1.35, j1: 41.34 },
  ];
  for (const s of shots) {
    const info = await pg.evaluate(o => window.__shoot(o), s);
    await new Promise(r => setTimeout(r, 700));
    await pg.screenshot({ path: path.join(OUT, s.tag + '.png') });
    console.log(s.tag, JSON.stringify(info));
  }
  await b.close();
  srv.close();
})().catch(e => { console.error(e); process.exit(1); });
