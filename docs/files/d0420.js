const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
(async () => {
  await new Promise(r => server.listen(9102, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 800 });
  await pg.goto('http://127.0.0.1:9102/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 800));

  const res = await pg.evaluate(() => {
    const v = window.__twin;
    v.setAutoRotate(false);
    // 机位：从传送带左前方俯视（近似用户截图角度）
    const s = v.normalizeScale, p = v.root.position;
    const cv = a => [p.x + a[0] * s, p.y + a[2] * s, p.z - a[1] * s];
    const C = cv([0.95, -1.55, 0.90]);
    v.controls.minDistance = 0.05;
    v.camera.position.set(C[0] + 0.35, C[1] + 1.05, C[2] + 0.95);
    v.controls.target.set(C[0] - 0.05, C[1] + 0.05, C[2]);
    v.camera.updateProjectionMatrix(); v.controls.update();
    v.scene.updateMatrixWorld(true);

    // 用射线在屏幕上打网格，取命中零件名
    const rc = new (v.constructor.RAY || Object)();
    return null;
  }).catch(e => String(e));

  // 用页面里的 pick 逻辑：直接调 v 的射线
  const grid = await pg.evaluate(() => {
    const v = window.__twin;
    const out = {};
    const W = v.stage.clientWidth, H = v.stage.clientHeight;
    // 从 viewer 上找 raycaster
    let rc = v.raycaster || null;
    if (!rc) return { err: 'no raycaster' };
    for (let iy = 0; iy <= 22; iy++) {
      for (let ix = 0; ix <= 30; ix++) {
        const x = (ix + 0.5) / 31 * W, y = (iy + 0.5) / 23 * H;
        const ndc = { x: (x / W) * 2 - 1, y: -(y / H) * 2 + 1 };
        // 借用内置拾取
        const hit = v['__pickAtXY'] ? v['__pickAtXY'](x, y) : null;
        if (hit) {
          const k = hit.name || '?';
          out[k] = (out[k] || 0) + 1;
        }
      }
    }
    return out;
  });
  console.log('GRID', JSON.stringify(grid));
  await b.close(); server.close();
})();
