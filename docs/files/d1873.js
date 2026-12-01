// 只显示匹配的 mesh，用指定机位截图：node solo_cam.js OUT.png "REGEX" PX PY PZ TX TY TZ
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
const [OUT, PAT, ...rest] = process.argv.slice(2);
const [PX, PY, PZ, TX, TY, TZ] = rest.slice(0, 6).map(Number);
const W = 1100, H = 900;
(async () => {
  await new Promise(r => server.listen(9158, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: W, height: H });
  await pg.goto('http://127.0.0.1:9158/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  const info = await pg.evaluate((PAT, PX, PY, PZ, TX, TY, TZ) => {
    const v = window.__twin; v.setAutoRotate(false);
    v.labelLayer.style.display = 'none';
    document.querySelectorAll('.overlay').forEach(e => e.remove());
    const re = new RegExp(PAT);
    v.scene.traverse(o => { if (o.isMesh) o.visible = re.test(o.name); });
    for (const bt of v.batches) bt.visible = false;
    v.controls.minDistance = 0.001; v.controls.maxDistance = 1e4;
    v.camera.position.set(PX, PY, PZ);
    v.controls.target.set(TX, TY, TZ);
    v.camera.updateProjectionMatrix(); v.controls.update();
    v.camera.updateMatrixWorld(true);
    const r = v.renderer.domElement.getBoundingClientRect();
    return [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)];
  }, PAT, PX, PY, PZ, TX, TY, TZ);
  await new Promise(r => setTimeout(r, 400));
  await pg.screenshot({ path: OUT, clip: { x: info[0], y: info[1], width: info[2], height: info[3] } });
  console.log('ok', info.join(','));
  await b.close(); server.close();
})();
