// 夹爪对比（中等距离、含挂载状态）：node tools/qa/grip_views.js
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
(async () => {
  await new Promise(r => server.listen(9135, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 820, height: 900 });
  await pg.goto('http://127.0.0.1:9135/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  // 挂上腕部夹爪（静止态是收起的，用户截图里能看到，说明很可能是在流程中/或另有夹爪）
  await pg.evaluate(() => { const v = window.__twin; v.flowAction && v.flowAction.setGripMounted(true); v.scene.updateMatrixWorld(true); });
  const views = [
    { out: '_v_wrist_a.png', t: [-0.2669, 2.9866, 0.3731], d: 2.2, up: 0.35 },
    { out: '_v_unload_a.png', t: [1.1585, 2.1153, 2.0518], d: 2.0, up: 0.30 },
  ];
  for (const s of views) {
    await pg.evaluate(async (T, D, UP) => {
      const v = window.__twin; v.setAutoRotate(false);
      v.labelLayer.style.display = 'none';
      document.querySelectorAll('.overlay').forEach(e => e.remove());
      v.controls.minDistance = 0.001; v.controls.maxDistance = 1e4;
      v.camera.fov = 26; v.camera.updateProjectionMatrix();
      v.camera.position.set(T[0] + D * 0.45, T[1] + D * UP, T[2] + D * 0.9);
      v.controls.target.set(T[0], T[1], T[2]);
      v.camera.updateMatrixWorld(true); v.controls.update();
    }, s.t, s.d, s.up);
    await new Promise(r => setTimeout(r, 400));
    const r = await pg.evaluate(() => { const r = window.__twin.renderer.domElement.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)]; });
    await pg.screenshot({ path: path.join(ROOT, s.out), clip: { x: r[0], y: r[1], width: r[2], height: r[3] } });
    console.log('shot', s.out);
  }
  await b.close(); server.close();
})();
