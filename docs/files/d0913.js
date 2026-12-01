/**
 * 环拍对照表：把当前待机姿态（j1 = 128.909°）从 12 个方位各拍一张，
 * 用来反推用户截图是从哪个方位看的（他的截图里小臂朝左上，说明机位与我假设的 51° 不同）。
 */
const puppeteer = require('puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = process.cwd();
const OUT = path.join(__dirname, '_docs', 'orbit');
const PORT = 9499;
const MIME = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css',
  '.glb': 'model/gltf-binary', '.wasm': 'application/wasm',
  '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml',
};
fs.mkdirSync(OUT, { recursive: true });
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
  await pg.setViewport({ width: 980, height: 720, deviceScaleFactor: 1.2 });
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 1500));
  for (let az = 0; az < 360; az += 30) {
    await pg.evaluate((azDeg) => {
      const T = window.__THREE, v = window.__twin, fa = v.flowAction;
      const base = fa.rigs.J1.getWorldPosition(new T.Vector3());
      const a = azDeg * Math.PI / 180, elev = 12 * Math.PI / 180;
      const dist = 3.6;
      v.controls.target.set(base.x, base.y + 1.55, base.z);
      v.camera.position.set(
        base.x + Math.cos(a) * Math.cos(elev) * dist,
        base.y + 1.55 + Math.sin(elev) * dist,
        base.z + Math.sin(a) * Math.cos(elev) * dist,
      );
      v.controls.update();
    }, az);
    await new Promise(r => setTimeout(r, 260));
    await pg.screenshot({ path: path.join(OUT, `az${String(az).padStart(3, '0')}.png`) });
  }
  console.log('done');
  await b.close();
  srv.close();
})();
