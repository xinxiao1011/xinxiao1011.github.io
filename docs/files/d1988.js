// 复刻用户截图的机位（俯视看底座），带标签，用于验收
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
const TAG = process.argv[2] || 'uv';
const W = 980, H = 760;
(async () => {
  await new Promise(r => server.listen(9171, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: W, height: H });
  await pg.goto('http://127.0.0.1:9171/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 1200));
  const shots = [
    { n: 'a', az: 0.85, el: 0.42, d: 1.75, ty: 0.10 },   // 用户截图机位（斜俯视看底座）
    { n: 'b', az: 0.55, el: 0.25, d: 1.45, ty: 0.00 },   // 更近
  ];
  for (const s of shots) {
    await pg.evaluate((s) => {
      const v = window.__twin;
      v.setAnimationPlaying(false); v.setAutoRotate(false); v.toggleLabels(true);
      const j1 = v.root.getObjectByName('RIG_J1');
      const e = j1.matrixWorld.elements, sc = Math.hypot(e[0], e[1], e[2]);
      const G = { x: e[12], z: e[14], top: e[13] + 0.203 * sc };
      v.camera.position.set(
        G.x + Math.sin(s.az) * s.d * Math.cos(s.el),
        G.top + 0.34 + Math.sin(s.el) * s.d,
        G.z + Math.cos(s.az) * s.d * Math.cos(s.el));
      v.controls.target.set(G.x, G.top + s.ty, G.z);
      v.camera.updateProjectionMatrix(); v.controls.update(); v.camera.updateMatrixWorld(true);
    }, s);
    await new Promise(r => setTimeout(r, 500));
    await pg.screenshot({ path: path.join(ROOT, `_checks/${TAG}_${s.n}.png`) });
    console.log('shot', s.n);
  }
  await b.close(); server.close();
})();
