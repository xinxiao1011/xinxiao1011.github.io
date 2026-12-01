/**
 * 第 136 轮：验证「爪口朝向是否随 j1 转」——setPose 里 J6 被设成 j1，
 * 若这正好抵消 J1 的旋转，则 j1 就是自由变量，改 j1 不会把夹爪拧歪。
 */
const puppeteer = require('puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = process.cwd();
const PORT = 9562;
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
  await pg.setViewport({ width: 900, height: 700, deviceScaleFactor: 1 });
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 2500));

  const out = await pg.evaluate(() => {
    const T = window.__THREE, v = window.__twin, fa = v.flowAction;
    const f = n => +n.toFixed(4);
    const D = r => +(r * 180 / Math.PI).toFixed(2);
    const tip1 = v.root.getObjectByName('补_夹爪_爪头1');
    const tipm = v.root.getObjectByName('补_夹爪_爪头-1');
    const L = [];
    // 夹爪挂载时才有爪头；先确认存在
    L.push('tip1=' + !!tip1 + ' tipm=' + !!tipm);
    const rows = [];
    for (const j1 of [1.0483, 1.2123, 0.8843]) {
      fa.setPose({ j1, j2: 0.497, j3: 0.6425, j5: 0.5013 });
      let ax = null, gp = null;
      if (tip1 && tipm) {
        const c1 = new T.Box3().setFromObject(tip1).getCenter(new T.Vector3());
        const c2 = new T.Box3().setFromObject(tipm).getCenter(new T.Vector3());
        ax = c2.clone().sub(c1);
        gp = c1.clone().add(c2).multiplyScalar(0.5);
      }
      // 工具轴：J6 局部 +Z 的世界方向
      const q = fa.rigs.J6.getWorldQuaternion(new T.Quaternion());
      const zax = new T.Vector3(0, 0, 1).applyQuaternion(q);
      rows.push({
        j1: f(j1),
        jawAz: ax ? D(Math.atan2(ax.z, ax.x)) : null,
        jawLen: ax ? f(ax.length() * 1000) : null,
        toolUp: [f(zax.x), f(zax.y), f(zax.z)],
        grip: gp ? [f(gp.x), f(gp.y), f(gp.z)] : null,
      });
    }
    L.push(JSON.stringify(rows, null, 1));
    return L.join('\n');
  });
  console.log(out);
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
