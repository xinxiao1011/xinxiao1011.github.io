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
  await new Promise(r => server.listen(9250, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 800 });
  pg.on('pageerror', e => console.log('[pageerror] ' + e.message));
  await pg.goto('http://127.0.0.1:9250/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 900));
  const go = async (name, pos, tgt) => {
    await pg.evaluate((pos, tgt) => {
      const v = window.__twin;
      v.setAutoRotate(false); v.setAnimationPlaying(false); v.toggleLabels(false);
      document.querySelectorAll('.overlay').forEach(e => e.remove());
      v.camera.fov = 30; v.camera.updateProjectionMatrix();
      v.camera.position.set(...pos); v.controls.target.set(...tgt); v.controls.update();
    }, pos, tgt);
    await new Promise(r => setTimeout(r, 400));
    await pg.screenshot({ path: path.join(ROOT, '_checks/' + name + '.png') });
  };
  await go('t68_top', [0.11, 3.05, -1.235], [0.11, 2.05, -1.235]);
  await go('t68_side', [0.11, 2.24, -0.62], [0.11, 2.12, -1.235]);
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
