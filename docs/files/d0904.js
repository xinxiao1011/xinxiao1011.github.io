// 同机位 A/B：补件 开 / 关，判断接缝到底补上了没有、有没有多出来的面
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
const W = 780, H = 780;
(async () => {
  await new Promise(r => server.listen(9201, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: W, height: H });
  await pg.goto('http://127.0.0.1:9201/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 900));
  await pg.evaluate((W, H) => {
    const v = window.__twin;
    v.setAnimationPlaying(false); v.setAutoRotate(false); v.toggleLabels(false);
    const c = v.renderer.domElement;
    c.style.position = 'fixed'; c.style.left = '0'; c.style.top = '0';
    c.style.width = W + 'px'; c.style.height = H + 'px'; c.style.zIndex = '99999';
    v.renderer.setSize(W, H, false); v.camera.aspect = W / H; v.camera.updateProjectionMatrix();
    v.root.traverse(o => { if (o.isMesh && /柜体/.test(o.name)) o.visible = false; });
  }, W, H);
  const AX = -0.4239, AZ = -0.3596, TOP = 2.2173;
  const VIEWS = [
    { n: 'a', az: 0.20, el: 0.30, d: 1.05 },   // 用户截图同款近景
    { n: 'b', az: -0.55, el: 0.24, d: 1.05 },
    { n: 'c', az: 0.95, el: 0.36, d: 1.05 },
  ];
  for (const s of VIEWS) {
    for (const on of [1, 0]) {
      await pg.evaluate((AX, AZ, TOP, az, el, d, on) => {
        const v = window.__twin;
        v.camera.position.set(AX + Math.sin(az) * d * Math.cos(el), TOP + 0.28 + Math.sin(el) * d, AZ + Math.cos(az) * d * Math.cos(el));
        v.controls.target.set(AX, TOP + 0.26, AZ);
        v.camera.updateProjectionMatrix(); v.controls.update(); v.camera.updateMatrixWorld(true);
        const nk = v.root.getObjectByName('NECK_FIX');
        if (nk) { nk.visible = !!on; nk.traverse(o => { o.visible = !!on; }); }
      }, AX, AZ, TOP, s.az, s.el, s.d, on);
      await new Promise(r => setTimeout(r, 330));
      await pg.screenshot({ path: path.join(ROOT, '_checks/ab2_' + s.n + (on ? '_on' : '_off') + '.png'), clip: { x: 0, y: 0, width: W, height: H } });
      console.log('shot', s.n, on ? 'on' : 'off');
    }
  }
  await b.close(); server.close();
})();
