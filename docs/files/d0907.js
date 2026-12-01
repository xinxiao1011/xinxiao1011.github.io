// 底座接缝复查：整屏渲染（强制 canvas 全屏，避免被右侧面板挤成窄条）
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
const W = 900, H = 820;
(async () => {
  await new Promise(r => server.listen(9199, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: W, height: H });
  await pg.goto('http://127.0.0.1:9199/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 900));
  console.log('NECK', JSON.stringify(await pg.evaluate(() => window.__twin.neckInfo || null)));
  await pg.evaluate((W, H) => {
    const v = window.__twin;
    v.setAnimationPlaying(false); v.setAutoRotate(false); v.toggleLabels(false);
    const c = v.renderer.domElement;
    c.style.position = 'fixed'; c.style.left = '0'; c.style.top = '0';
    c.style.width = W + 'px'; c.style.height = H + 'px'; c.style.zIndex = '99999';
    v.renderer.setSize(W, H, false);
    v.camera.aspect = W / H; v.camera.updateProjectionMatrix();
    v.root.traverse(o => { if (o.isMesh && /柜体/.test(o.name)) o.visible = false; });
  }, W, H);

  const AX = -0.4239, AZ = -0.3596, TOP = 2.2173;
  const VIEWS = [
    { n: 'a', j1: 0, az: 0.00, el: 0.30, d: 2.30 },   // 正前
    { n: 'b', j1: 0, az: -0.85, el: 0.34, d: 2.20 },  // 左前
    { n: 'c', j1: 0, az: 0.85, el: 0.34, d: 2.20 },   // 右前
    { n: 'd', j1: 0, az: 3.14, el: 0.26, d: 2.20 },   // 正后
    { n: 'e', j1: 45, az: 0.55, el: 0.45, d: 1.85 },  // 用户视角（斜俯视）
    { n: 'f', j1: 110, az: 0.20, el: 0.16, d: 2.10 }, // 低角度看接缝
    { n: 'g', j1: 200, az: -0.55, el: 0.50, d: 1.90 },
    { n: 'h', j1: 300, az: 2.30, el: 0.30, d: 2.10 },
  ];
  for (const s of VIEWS) {
    await pg.evaluate((j1, AX, AZ, TOP, az, el, d) => {
      const v = window.__twin;
      v.root.getObjectByName('RIG_J1').rotation.set(0, j1 * Math.PI / 180, 0);
      v.root.getObjectByName('RIG_J2').rotation.set(0.10, 0, 0);
      v.scene.updateMatrixWorld(true);
      v.camera.position.set(AX + Math.sin(az) * d * Math.cos(el), TOP + 0.38 + Math.sin(el) * d, AZ + Math.cos(az) * d * Math.cos(el));
      v.controls.target.set(AX, TOP + 0.16, AZ);
      v.camera.updateProjectionMatrix(); v.controls.update(); v.camera.updateMatrixWorld(true);
    }, s.j1, AX, AZ, TOP, s.az, s.el, s.d);
    await new Promise(r => setTimeout(r, 380));
    await pg.screenshot({ path: path.join(ROOT, '_checks/nv_' + s.n + '.png'), clip: { x: 0, y: 0, width: W, height: H } });
    console.log('shot', s.n, 'J1=' + s.j1);
  }
  await b.close(); server.close();
})();
