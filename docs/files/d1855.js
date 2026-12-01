const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const OUT = path.join(ROOT, '_checks', 'beltseq');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
(async () => {
  fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT, { recursive: true });
  await new Promise(r => server.listen(9107, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 620 });
  await pg.goto('http://127.0.0.1:9107/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 900));

  await pg.evaluate(() => {
    const v = window.__twin;
    v.setAutoRotate(false);
    const s = v.normalizeScale, p = v.root.position;
    const cv = a => [p.x + a[0] * s, p.y + a[2] * s, p.z - a[1] * s];
    const C = cv([1.00, -1.48, 0.92]);
    v.controls.minDistance = 0.02;
    v.camera.position.set(C[0] - 1.05, C[1] + 1.05, C[2] + 1.35);
    v.controls.target.set(C[0] + 0.02, C[1] + 0.02, C[2] - 0.02);
    v.camera.updateProjectionMatrix(); v.controls.update();
    document.querySelector('.overlay')?.remove();
    v.toggleLabels(false);   // 动图只看输送，不叠标签
  });
  await new Promise(r => setTimeout(r, 600));

  const N = 30;
  const el = await pg.$('#stage');
  for (let i = 0; i < N; i++) {
    await (el || pg).screenshot({ path: path.join(OUT, 'f' + String(i).padStart(3, '0') + '.png') });
    await new Promise(r => setTimeout(r, 100));
  }
  console.log('FRAMES', N);
  await b.close(); server.close();
})();
