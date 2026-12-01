/**
 * 第 133c 轮：量「滑桥1 / 滑桥2」（工作台_工装53 / 54）的世界朝向与屏幕朝向。
 * 目标：找出它们的「侧面」法向与长轴，判断小臂要转到哪个方位才与侧面平行、且整臂正对屏幕。
 */
const puppeteer = require('puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = process.cwd();
const PORT = 9538;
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
    const base = fa.rigs.J1.getWorldPosition(new T.Vector3());
    const cam = v.camera;
    const out = {};

    for (const nm of ['工作台_工装53', '工作台_工装54']) {
      const o = v.root.getObjectByName(nm);
      if (!o) { out[nm] = 'MISSING'; continue; }
      const bb = new T.Box3().setFromObject(o);
      const s = bb.getSize(new T.Vector3()), c = bb.getCenter(new T.Vector3());
      const q = o.getWorldQuaternion(new T.Quaternion());
      const axes = {};
      for (const [k, d] of [['localX', [1, 0, 0]], ['localY', [0, 1, 0]], ['localZ', [0, 0, 1]]]) {
        const w = new T.Vector3(...d).applyQuaternion(q);
        axes[k] = {
          world: [w.x, w.y, w.z].map(n => +n.toFixed(3)),
          az: D(Math.atan2(w.z, w.x)),
          elev: D(Math.asin(Math.max(-1, Math.min(1, w.y)))),
        };
      }
      // 长轴：包围盒最大那一维
      const dims = [['x', s.x], ['y', s.y], ['z', s.z]].sort((a, b2) => b2[1] - a[1]);
      out[nm] = {
        size: [s.x, s.y, s.z].map(n => +n.toFixed(3)),
        center: [c.x, c.y, c.z].map(n => +n.toFixed(3)),
        quat: [q.x, q.y, q.z, q.w].map(n => +n.toFixed(4)),
        yawDeg: D(2 * Math.atan2(q.y, q.w)),
        axes,
        longest: dims[0][0],
      };
    }

    // 相机光轴方位 & 视线方位
    out.cam = {
      azToTarget: D(Math.atan2(cam.position.z - v.controls.target.z, cam.position.x - v.controls.target.x)),
      azToBase: D(Math.atan2(cam.position.z - base.z, cam.position.x - base.x)),
      elev: D(Math.asin((cam.position.y - v.controls.target.y) / cam.position.distanceTo(v.controls.target))),
    };
    out.idle = { j1: D(fa.idleJ1), foreAz: D(90 - fa.idleJ1 * 180 / Math.PI) };
    out.childNames53 = [];
    const o53 = v.root.getObjectByName('工作台_工装53');
    if (o53) o53.traverse(t => { if (t.name && t !== o53) out.childNames53.push(t.name); });
    return out;
  });
  console.log(JSON.stringify(res, null, 1));
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
