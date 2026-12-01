// 交付图：静止（第三格有待夹盒）/ 流程结束（第三格空 + 固定台有盒）/ 固定台近景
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
  await new Promise(r => server.listen(9242, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'],
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1400, height: 900 });
  pg.on('pageerror', e => console.log('[pageerror] ' + e.message));
  await pg.goto('http://127.0.0.1:9242/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 900));

  await pg.evaluate(() => {
    const v = window.__twin;
    v.setAutoRotate(false); v.setAnimationPlaying(false); v.toggleLabels(false);
    document.querySelectorAll('.overlay').forEach(e => e.remove());
    v.camera.fov = 32; v.camera.updateProjectionMatrix();
  });

  const shot = async (name, cx, cy, cz, dx, dy, dz, clip) => {
    await pg.evaluate((cx, cy, cz, dx, dy, dz) => {
      const v = window.__twin;
      v.camera.position.set(cx + dx, cy + dy, cz + dz);
      v.controls.target.set(cx, cy, cz);
      v.controls.update();
    }, cx, cy, cz, dx, dy, dz);
    await new Promise(r => setTimeout(r, 400));
    await pg.screenshot({ path: path.join(ROOT, '_checks/' + name + '.png'), clip });
  };

  const CELL_CLIP = { x: 240, y: 130, width: 780, height: 560 };
  await shot('g3_cells_before', 0.11, 2.22, -1.235, -0.16, 0.52, 0.72, CELL_CLIP);

  await pg.evaluate(() => {
    const fa = window.__twin.flowAction;
    fa.trigger();
    let g = 0; while (fa.active && g++ < 40000) fa.update(1 / 120);
  });
  await new Promise(r => setTimeout(r, 500));

  await shot('g3_cells_after', 0.11, 2.22, -1.235, -0.16, 0.52, 0.72, CELL_CLIP);
  await shot('g3_fix_after', 0.4165, 2.09, 0.1233, 0.05, 0.46, 0.62, { x: 240, y: 130, width: 780, height: 560 });
  await shot('g3_wide_after', 0.42, 1.95, -0.45, 1.30, 0.98, 1.55, { x: 90, y: 40, width: 1120, height: 700 });

  await b.close(); server.close();
})();
