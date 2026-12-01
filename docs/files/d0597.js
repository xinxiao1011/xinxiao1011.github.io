/**
 * 诊断：脚本 setPose 到底有没有落到渲染上？
 * 做法：设 j1 = 90，然后在 0 / 300 / 1200 ms 各读一次 J1 世界四元数 + J4 世界坐标，
 *      看是不是被「每帧的东西」写回去。
 */
const puppeteer = require('puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = process.cwd();
const PORT = 9542;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.hdr': 'application/octet-stream' };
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
    headless: 'new', args: ['--no-sandbox', '--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'],
  });
  const pg = await b.newPage();
  await pg.setViewport({ width: 800, height: 600, deviceScaleFactor: 1 });
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 1500));

  const snap = () => {
    const v = window.__twin, T = window.__THREE, fa = v.flowAction;
    const D = r => +(r * 180 / Math.PI).toFixed(2);
    const j1q = fa.rigs.J1.getWorldQuaternion(new T.Quaternion());
    const e = new T.Euler().setFromQuaternion(j1q, 'YXZ');
    const j4 = fa.rigs.J4.getWorldPosition(new T.Vector3());
    const j3 = fa.rigs.J3.getWorldPosition(new T.Vector3());
    return {
      j1eulerY: D(e.y), idleJ1: D(fa.idleJ1),
      j4: [j4.x, j4.y, j4.z].map(n => +n.toFixed(3)),
      foreAz: D(Math.atan2(j4.z - j3.z, j4.x - j3.x)),
      mixerTime: v.mixer ? +v.mixer.time.toFixed(2) : null,
      actions: v.mixer ? v.mixer._actions.length : null,
    };
  };

  console.log('init', JSON.stringify(await pg.evaluate(snap)));
  await pg.evaluate(() => {
    const fa = window.__twin.flowAction;
    fa.idleJ1 = Math.PI / 2;                      // j1 = 90°
    fa.prevPose = fa.idlePose;
    fa.setPose(fa.idlePose);
  });
  console.log('t0  ', JSON.stringify(await pg.evaluate(snap)));
  await new Promise(r => setTimeout(r, 300));
  console.log('t300', JSON.stringify(await pg.evaluate(snap)));
  await new Promise(r => setTimeout(r, 900));
  console.log('t1200', JSON.stringify(await pg.evaluate(snap)));
  await pg.screenshot({ path: path.join(__dirname, '_scratch', 'round133b', 'diag_j1_90.png') });
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
