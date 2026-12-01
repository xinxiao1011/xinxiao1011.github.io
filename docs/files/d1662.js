/**
 * 第 132 轮取证 B：扫描 (j3, j5) 对待机姿态的影响 —— 目标是把「大臂竖直 + 小臂水平朝人」
 * 改成实体照的「大臂竖直 + 小臂向上收 + 法兰朝上」。
 * 输出：小臂仰角 foreElev、法兰轴仰角 toolElev、法兰轴水平方位差 dAz（相对相机方位）。
 */
const puppeteer = require('puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = process.cwd();
const OUT = path.join(__dirname, '_scratch', 'round132');
const PORT = 9518;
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
  const errs = [];
  pg.on('pageerror', e => errs.push('pageerror: ' + e.message));
  pg.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 2200));

  const rows = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, fa = v.flowAction;
    const W = o => o.getWorldPosition(new T.Vector3());
    const q = o => o.getWorldQuaternion(new T.Quaternion());
    const base = W(fa.rigs.J1);
    const camAz = Math.atan2(v.camera.position.z - base.z, v.camera.position.x - base.x);
    const out = [];
    const deg = r => +(r * 180 / Math.PI).toFixed(2);
    const norm = a => Math.atan2(Math.sin(a), Math.cos(a));
    for (const j3d of [-110, -100, -95, -90, -85, -80, -70, -60]) {
      for (const j5d of [-20, -10, 0, 10, 20, 30, 45]) {
        const p = { j1: fa.idleJ1, j2: 0, j3: j3d * Math.PI / 180, j5: j5d * Math.PI / 180 };
        fa.setPose(p);
        const j3 = W(fa.rigs.J3), j4 = W(fa.rigs.J4), j6 = W(fa.rigs.J6);
        const fore = j4.clone().sub(j3).normalize();
        const tool = new T.Vector3(0, 0, 1).applyQuaternion(q(fa.rigs.J6)).normalize();
        out.push({
          j3: j3d, j5: j5d,
          foreElev: deg(Math.asin(fore.y)),
          toolElev: deg(Math.asin(tool.y)),
          dAz: deg(norm(Math.atan2(tool.z, tool.x) - camAz)),
          j6y: +j6.y.toFixed(3),
        });
      }
    }
    fa.applyRest();
    return out;
  });

  console.log('camAz/rows:');
  for (const r of rows) {
    if (Math.abs(r.dAz) < 6 || r.j5 === 0) console.log(JSON.stringify(r));
  }
  console.log('all rows:', rows.length, 'errors:', errs.length ? errs.slice(0, 3) : 'none');
  await b.close(); srv.close();
})().catch(e => { console.error('FAIL', e); process.exit(1); });
