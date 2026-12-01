const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream' }); s.end(d);
  });
});
(async () => {
  await new Promise(r => server.listen(8947, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1500, height: 1000 });
  await pg.goto('http://127.0.0.1:8947/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 600));
  await pg.evaluate(() => {
    const v = window.__twin, s = v.normalizeScale, p = v.root.position;
    if (v.mixer && v.animActions) { v.animActions.forEach(a => a.paused = true); v.mixer.setTime(0); }
    const cv = b => [p.x + b[0] * s, p.y + b[2] * s, p.z - b[1] * s];
    const C = cv([1.30, -2.10, 1.60]), T = cv([0.46, -1.05, 1.35]);
    v.camera.position.set(C[0], C[1], C[2]);
    v.controls.target.set(T[0], T[1], T[2]);
    v.camera.near = 0.001; v.camera.far = 100; v.camera.updateProjectionMatrix();
    v.controls.update();
  });
  await new Promise(r => setTimeout(r, 800));
  for (const [x, y] of [[537, 600], [560, 590], [520, 610], [578, 400], [578, 200]]) {
    await pg.mouse.click(x, y);
    await new Promise(r => setTimeout(r, 200));
    const sel = await pg.evaluate(() => document.getElementById('hud-sel').textContent.trim());
    console.log('PIXEL', x, y, '->', sel);
  }
  await b.close(); server.close();
})();
