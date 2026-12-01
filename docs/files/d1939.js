/**
 * 第 133 轮：求「画面上小臂与大臂成严格 90°」的 j1。
 * 原理：大臂竖直 → 屏幕上恒为竖线；小臂水平 → 屏幕上是否横平，取决于小臂水平方位 θ 与
 * 相机视线的方位关系。θ ⊥ 相机方位时，小臂投影严格水平，表观角 = 90.00°。
 * θ = 90° − j1（已在本轮实测确认），所以只需要扫 j1 找投影角 = 90 的根。
 */
const puppeteer = require('puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = process.cwd();
const OUT = path.join(__dirname, '_scratch', 'round133');
const PORT = 9533;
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
  await new Promise(r => setTimeout(r, 1600));

  const res = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, fa = v.flowAction;
    const D = r => +(r * 180 / Math.PI).toFixed(3);
    const W = o => o.getWorldPosition(new T.Vector3());
    const cam = v.camera, W0 = window.innerWidth, H0 = window.innerHeight;
    const px = p => { const q = p.clone().project(cam); return [(q.x + 1) / 2 * W0, (1 - q.y) / 2 * H0]; };
    const base = W(fa.rigs.J1), tgt = v.controls.target.clone();

    const measure = () => {
      v.root.updateMatrixWorld(true);
      const p2 = W(fa.rigs.J2), p3 = W(fa.rigs.J3), p4 = W(fa.rigs.J4);
      const fore = p4.clone().sub(p3);
      const th = D(Math.atan2(fore.z, fore.x));
      const S2 = px(p2), S3 = px(p3), S4 = px(p4);
      const ax = S2[0] - S3[0], ay = S2[1] - S3[1];
      const fx = S4[0] - S3[0], fy = S4[1] - S3[1];
      const ang = D(Math.acos((ax * fx + ay * fy) / (Math.hypot(ax, ay) * Math.hypot(fx, fy))));
      return { th, app: +(180 - ang).toFixed(2), tilt: +D(Math.atan2(-fy, Math.abs(fx))).toFixed(2), len: +Math.hypot(fx, fy).toFixed(1) };
    };

    const out = [];
    for (let j = -60; j <= -35; j += 0.5) {
      fa.setPose({ j1: j * Math.PI / 180, j2: fa.idlePose.j2, j3: fa.idlePose.j3, j5: fa.idlePose.j5 });
      const m = measure();
      out.push([j, m.th, m.tilt, m.app, m.len]);
    }
    fa.setPose(fa.idlePose);

    return {
      camAzFromTarget: D(Math.atan2(cam.position.z - tgt.z, cam.position.x - tgt.x)),
      camAzFromBase: D(Math.atan2(cam.position.z - base.z, cam.position.x - base.x)),
      camElev: D(Math.asin((cam.position.y - tgt.y) / cam.position.distanceTo(tgt))),
      out,
    };
  });

  console.log('camAz(target)', res.camAzFromTarget, ' camAz(base)', res.camAzFromBase, ' elev', res.camElev);
  console.log('j1\tθ(小臂方位)\t屏幕倾角\t表观角\t小臂屏幕长');
  for (const r of res.out) console.log(r.join('\t'));
  await b.close();
  srv.close();
})().catch(e => { console.error(e); process.exit(1); });
