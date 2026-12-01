/* 探测：J1 转到不同角度时，小臂指向哪里；给出「朝向屏幕」所需的角度
 * 用法：node tools/qa/probe_turn.js
 */
const puppeteer = require('puppeteer-core');
const http = require('http'), fs = require('fs'), path = require('path');

const ROOT = path.resolve(__dirname, '../..');
const PORT = 9477;
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm',
  '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg',
};
const server = http.createServer((q, r) => {
  let p = decodeURIComponent(q.url.split('?')[0]);
  if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { r.writeHead(404); return r.end('nf'); }
    r.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    r.end(d);
  });
});

(async () => {
  await new Promise(r => server.listen(PORT, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new',
    args: ['--no-sandbox', '--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'],
  });
  const pg = await b.newPage();
  await pg.setViewport({ width: 1200, height: 800, deviceScaleFactor: 1 });
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 800));

  const res = await pg.evaluate(() => {
    const v = window.__twin, fa = v.flowAction, T = window.__THREE;
    const base = fa.rigs.J1.getWorldPosition(new T.Vector3());
    const cam = v.camera.position.clone();
    const out = [];
    const restJ1 = 0.2098;
    const probe = (j1, tag) => {
      fa.setPose({ j1, j2: 0, j3: 0, j5: Math.PI / 2 });
      const j6 = fa.rigs.J6.getWorldPosition(new T.Vector3());
      const dx = j6.x - base.x, dz = j6.z - base.z;
      out.push({
        tag, j1: +j1.toFixed(4),
        j6: [+j6.x.toFixed(3), +j6.y.toFixed(3), +j6.z.toFixed(3)],
        dir: [+dx.toFixed(3), +dz.toFixed(3)],
        angDeg: +(Math.atan2(dz, dx) * 180 / Math.PI).toFixed(1),
      });
    };
    probe(restJ1, 'rest');
    probe(restJ1 + Math.PI / 2, 'rest+90');
    probe(restJ1 - Math.PI / 2, 'rest-90');
    probe(0, 'j1=0');
    // 相机方位（从底座指向相机）
    const cd = Math.atan2(cam.z - base.z, cam.x - base.x) * 180 / Math.PI;
    return {
      base: [+base.x.toFixed(3), +base.y.toFixed(3), +base.z.toFixed(3)],
      camera: [+cam.x.toFixed(2), +cam.y.toFixed(2), +cam.z.toFixed(2)],
      camDirDeg: +cd.toFixed(1),
      out,
    };
  });
  console.log(JSON.stringify(res, null, 1));

  await b.close();
  server.close();
})();
