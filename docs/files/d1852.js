const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
// 绕机械臂转一圈：方位角
const AZ = [0, 55, 120, 200, 280];
(async () => {
  await new Promise(r => server.listen(9000, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 900 });
  await pg.goto('http://127.0.0.1:9000/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 800));
  for (const az of AZ) {
    await pg.evaluate((az) => {
      const v = window.__twin, s = v.normalizeScale, p = v.root.position;
      const cv = b => [p.x + b[0] * s, p.y + b[2] * s, p.z - b[1] * s];
      const C = cv([0.45, -1.05, 1.20]);
      const R = 2.3, a = az * Math.PI / 180;
      v.controls.minDistance = 0.05;
      v.camera.position.set(C[0] + Math.sin(a) * R, C[1] + 0.85, C[2] + Math.cos(a) * R);
      v.controls.target.set(C[0], C[1] - 0.15, C[2]);
      v.camera.updateProjectionMatrix(); v.controls.update();
    }, az);
    await new Promise(r => setTimeout(r, 500));
    await pg.screenshot({ path: path.join(ROOT, '_checks', 'orb_' + az + '.png') });
    console.log('ORBIT', az);
  }
  await b.close(); server.close();
})();
