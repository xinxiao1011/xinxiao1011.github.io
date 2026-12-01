// 批量取景：一次浏览器会话拍多张（同一相机偏移，仅目标点不同），便于拼成九宫格巡看
// node mosaic.js PREFIX "x,z;x,z;..." [hOffset] [dist] [camY]
// 相机 = target + (dist, camY, dist)，看向 target(-y 到台面)
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
const PREFIX = process.argv[2] || '_checks/tile';
const PTS = (process.argv[3] || '').split(';').filter(Boolean).map(s => s.split(',').map(Number));
const DIST = parseFloat(process.argv[4] || '0.75');
const CAMY = parseFloat(process.argv[5] || '2.75');
const TY = parseFloat(process.argv[6] || '1.72');
const W = parseInt(process.env.W || '900'), H = parseInt(process.env.H || '900');
(async () => {
  await new Promise(r => server.listen(9191, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: W, height: H });
  await pg.goto('http://127.0.0.1:9191/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 700));
  const rect = await pg.evaluate(() => {
    const v = window.__twin; v.setAutoRotate(false);
    v.labelLayer.style.display = 'none'; v.toggleLabels && v.toggleLabels(false);
    document.querySelectorAll('.overlay').forEach(e => e.remove());
    v.controls.minDistance = 0.001; v.controls.maxDistance = 1e4;
    const r = v.renderer.domElement.getBoundingClientRect();
    return [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)];
  });
  const clip = { x: rect[0], y: rect[1], width: rect[2], height: rect[3] };
  let i = 0;
  for (const [x, z] of PTS) {
    await pg.evaluate((x, z, d, cy, ty) => {
      const v = window.__twin;
      v.camera.position.set(x + d, cy, z + d);
      v.controls.target.set(x, ty, z);
      v.camera.updateProjectionMatrix(); v.controls.update();
      v.camera.updateMatrixWorld(true); v.scene.updateMatrixWorld(true);
    }, x, z, DIST, CAMY, TY);
    await new Promise(r => setTimeout(r, 350));
    const f = PREFIX + String(i).padStart(2, '0') + '.png';
    await pg.screenshot({ path: f, clip });
    console.log(f, 'target', x, z);
    i++;
  }
  await b.close(); server.close();
})();
