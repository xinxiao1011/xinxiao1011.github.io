// A/B 对比：同一机位，NECK_FIX 显示 / 隐藏各一张
// node nkab.js TAG
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
const TAG = process.argv[2] || 'ab';
(async () => {
  await new Promise(r => server.listen(9177, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 820 });
  await pg.goto('http://127.0.0.1:9177/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await pg.evaluate(() => {
    const v = window.__twin;
    v.setAnimationPlaying(false); v.setAutoRotate(false); v.toggleLabels(false);
    document.querySelectorAll('.overlay,.hud,.toolbar,.card,.lb-layer').forEach(e => e.style.display = 'none');
    v.root.getObjectByName('RIG_J1').rotation.set(0, 0, 0);
    v.root.getObjectByName('RIG_J2').rotation.set(0.18, 0, 0);
    v.scene.updateMatrixWorld(true);
  });
  await new Promise(r => setTimeout(r, 700));
  const rect = await pg.evaluate(() => { const r = window.__twin.renderer.domElement.getBoundingClientRect(); return { x: Math.round(r.left), y: Math.round(r.top), width: Math.round(r.width), height: Math.round(r.height) }; });
  const VIEWS = [
    { n: 'a', p: [-0.10, 3.02, 1.40], t: [-0.43, 2.26, -0.44] },   // 用户截图同款
    { n: 'b', p: [-1.55, 2.78, 1.05], t: [-0.43, 2.18, -0.44] },   // 斜前方
  ];
  for (const vw of VIEWS) {
    for (const on of [1, 0]) {
      await pg.evaluate((p, t, on) => {
        const v = window.__twin;
        const nk = v.root.getObjectByName('NECK_FIX'); if (nk) nk.visible = !!on;
        v.camera.position.set(p[0], p[1], p[2]);
        v.controls.target.set(t[0], t[1], t[2]);
        v.camera.updateProjectionMatrix(); v.controls.update(); v.camera.updateMatrixWorld(true);
      }, vw.p, vw.t, on);
      await new Promise(r => setTimeout(r, 400));
      await pg.screenshot({ path: `_checks/${TAG}_${vw.n}_${on ? 'on' : 'off'}.png`, clip: rect });
    }
    console.log('shot', vw.n);
  }
  await b.close(); server.close();
})();
