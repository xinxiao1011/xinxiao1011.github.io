// 网格巡拍：在台面上按 XZ 网格逐格近距离斜拍，用于找某个形状
// node sweep2.js OUTPREFIX [dist] [az] [el] [x0] [x1] [zx0] [nx] [nz]
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
const PFX = process.argv[2] || '_checks/sw';
const D = parseFloat(process.argv[3] || '1.1');
const AZ = parseFloat(process.argv[4] || '12') * Math.PI / 180;
const EL = parseFloat(process.argv[5] || '34') * Math.PI / 180;
const X0 = parseFloat(process.argv[6] || '-0.7'), X1 = parseFloat(process.argv[7] || '0.7');
const Z0 = parseFloat(process.argv[8] || '-0.95'), Z1 = parseFloat(process.argv[9] || '1.25');
const NX = parseInt(process.argv[10] || '4'), NZ = parseInt(process.argv[11] || '5');
const TY = parseFloat(process.env.TY || '0.85');
(async () => {
  await new Promise(r => server.listen(9134, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
  await pg.goto('http://127.0.0.1:9134/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 700));
  const rect = await pg.evaluate(() => {
    const v = window.__twin; v.setAutoRotate(false);
    v.labelLayer.style.display = 'none';
    document.querySelectorAll('.overlay').forEach(e => e.remove());
    v.controls.minDistance = 0.001; v.controls.maxDistance = 1e4;
    const r = v.renderer.domElement.getBoundingClientRect();
    return [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)];
  });
  let i = 0;
  for (let iy = 0; iy < NZ; iy++) for (let ix = 0; ix < NX; ix++) {
    const tx = X0 + (X1 - X0) * (ix + 0.5) / NX, tz = Z0 + (Z1 - Z0) * (iy + 0.5) / NZ;
    await pg.evaluate((tx, tz, D, AZ, EL, TY) => {
      const v = window.__twin;
      v.camera.position.set(tx + D * Math.cos(EL) * Math.sin(AZ), TY + D * Math.sin(EL), tz + D * Math.cos(EL) * Math.cos(AZ));
      v.controls.target.set(tx, TY, tz);
      v.camera.updateProjectionMatrix(); v.controls.update();
      v.camera.updateMatrixWorld(true);
    }, tx, tz, D, AZ, EL, TY);
    await new Promise(r => setTimeout(r, 200));
    await pg.screenshot({ path: `${PFX}_${String(i).padStart(2, '0')}_x${tx.toFixed(2)}z${tz.toFixed(2)}.png`, clip: { x: rect[0], y: rect[1], width: rect[2], height: rect[3] } });
    i++;
  }
  console.log('shots', i);
  await b.close(); server.close();
})();
