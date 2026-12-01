const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    s.end(d);
  });
});
(async () => {
  await new Promise(r => server.listen(9284, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1500, height: 1000 });
  pg.on('pageerror', e => console.log('[pageerror] ' + e.message));
  await pg.goto('http://127.0.0.1:9284/index.html?v=1', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 1200));
  await pg.evaluate(() => {
    const v = window.__twin;
    document.querySelectorAll('.lb-layer,#tree,.panel,.sidebar').forEach(e => e.style.display = 'none');
    v.labelsVisible = false;
    if (v.labelLayer) v.labelLayer.style.display = 'none';
    v.controls.enabled = false;
  });

  const shots = [
    ['top45', [0.416, 2.01, 0.12], 0.90, [0.416, 3.4, 0.121]],
    ['top45b', [0.416, 2.01, 0.02], 0.62, [0.416, 3.0, 0.021]],
    ['pers45', [0.416, 2.01, 0.12], 0.90, [0.95, 3.1, 1.35]],
    ['top02', [0.102, 2.39, -1.877], 0.95, [0.102, 3.6, -1.876]],
    ['pers02', [0.102, 2.39, -1.877], 0.95, [0.66, 3.2, -0.95]],
    ['pers01', [-0.46, 1.9, 0.87], 0.80, [-1.35, 2.5, 1.85]],
  ];
  for (const [name, tgt, h, camPos] of shots) {
    await pg.evaluate(({ tgt, h, camPos }) => {
      const v = window.__twin;
      const cam = v.camera;
      const d = Math.hypot(camPos[0] - tgt[0], camPos[1] - tgt[1], camPos[2] - tgt[2]);
      cam.fov = 2 * Math.atan((h / 2) / d) * 180 / Math.PI;
      cam.updateProjectionMatrix();
      cam.position.set(camPos[0], camPos[1], camPos[2]);
      v.controls.target.set(tgt[0], tgt[1], tgt[2]);
      v.controls.update();
      cam.lookAt(tgt[0], tgt[1], tgt[2]);
    }, { tgt, h, camPos });
    await new Promise(r => setTimeout(r, 500));
    await pg.screenshot({ path: ROOT + '/_f2s_' + name + '.png' });
  }
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
