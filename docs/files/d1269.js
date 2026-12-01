/**
 * 第 133b 轮：量「滑桥」部件的世界朝向，求让小臂与它侧面平行的 j1。
 * 输出：所有名字含「滑桥」的部件 —— 包围盒尺寸、水平长轴方位角；再换算成待机 j1 与屏幕倾角。
 */
const puppeteer = require('puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = process.cwd();
const PORT = 9537;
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

    // 先看名字里有哪些「桥」相关件
    const names = new Set();
    v.root.traverse(o => { if (o.name && /桥/.test(o.name)) names.add(o.name); });

    const items = [];
    const seen = new Set();
    v.root.traverse(o => {
      if (!o.isMesh || !o.name || !/桥/.test(o.name)) return;
      const key = o.name;
      if (seen.has(key)) return;
      seen.add(key);
      const bb = new T.Box3().setFromObject(o);
      if (bb.isEmpty()) return;
      const s = bb.getSize(new T.Vector3());
      const c = bb.getCenter(new T.Vector3());
      // 包围盒的水平长轴方位（矩形盒必然是轴对齐的，斜置件靠父级四元数还原）
      const q = o.getWorldQuaternion(new T.Quaternion());
      const ax = new T.Vector3(1, 0, 0).applyQuaternion(q); ax.y = 0; ax.normalize();
      items.push({
        name: key,
        size: [s.x, s.y, s.z].map(n => +n.toFixed(3)),
        center: [c.x, c.y, c.z].map(n => +n.toFixed(3)),
        xAxisAz: D(Math.atan2(ax.z, ax.x)),
        worldQ: [q.x, q.y, q.z, q.w].map(n => +n.toFixed(4)),
        quatY: D(2 * Math.atan2(q.y, q.w)),
      });
    });

    return {
      names: [...names].slice(0, 40),
      items: items.slice(0, 20),
      base: [base.x, base.y, base.z].map(n => +n.toFixed(3)),
      camAzTarget: D(Math.atan2(cam.position.z - v.controls.target.z, cam.position.x - v.controls.target.x)),
      idleJ1: D(fa.idleJ1),
    };
  });

  console.log(JSON.stringify(res, null, 1));
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
