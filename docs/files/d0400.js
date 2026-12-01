// 机械臂本体取证：只留机械臂各段 + 底座，六个方位整屏渲染
// node armshot.js [tag]
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
const TAG = process.argv[2] || 'as';
const KEEP_SRC = process.env.KEEP || '^IRB_|补_夹爪';
const W = 860, H = 900;
(async () => {
  await new Promise(r => server.listen(9177, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: W, height: H });
  await pg.goto('http://127.0.0.1:9177/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 900));

  const info = await pg.evaluate(() => window.__twin.neckInfo || null);
  console.log('NECK', JSON.stringify(info));

  await pg.evaluate((W, H, KEEP_SRC) => {
    const v = window.__twin;
    v.setAnimationPlaying(false); v.setAutoRotate(false); v.toggleLabels(false);
    const c = v.renderer.domElement;
    c.style.position = 'fixed'; c.style.left = '0'; c.style.top = '0';
    c.style.width = W + 'px'; c.style.height = H + 'px'; c.style.zIndex = '99999';
    v.renderer.setSize(W, H, false);
    v.camera.aspect = W / H; v.camera.updateProjectionMatrix();
    // 只留机械臂：其余全部隐藏（批次 mesh 也在 scene 上，按名字过滤）
    const keep = new RegExp(KEEP_SRC);
    v.scene.traverse(o => {
      if (!o.isMesh) return;
      const nm = o.name || '';
      if (!keep.test(nm)) o.visible = false;
    });
    v.grid.visible = false;
    document.querySelectorAll('.hud,.toolbar,#card-info,.lb-layer,.panel,#panel,.side').forEach(e => e.style.visibility = 'hidden');
  }, W, H, KEEP_SRC);

  // 底座中心与筒口高度：取 RIG_J1 世界位置 + 局部的 0.238（筒口）
  const G = await pg.evaluate(() => {
    const v = window.__twin;
    const j1 = v.root.getObjectByName('RIG_J1');
    const e = j1.matrixWorld.elements;
    const s = Math.hypot(e[0], e[1], e[2]);      // 该节点的世界缩放
    return { x: e[12], z: e[14], top: e[13] + 0.238 * s };
  });
  console.log('GEO', JSON.stringify(G));

  const VIEWS = [
    { n: '1', j1: 0, az: 0.00, el: 0.06, d: 2.05, ty: -0.10 },  // 正面平视底座
    { n: '2', j1: 0, az: 0.80, el: 0.14, d: 2.05, ty: -0.10 },  // 右前
    { n: '3', j1: 0, az: 2.30, el: 0.16, d: 2.05, ty: -0.10 },  // 左后
    { n: '4', j1: 0, az: 0.55, el: 0.55, d: 2.20, ty: -0.05 },  // 俯视
    { n: '5', j1: 0, az: 0.30, el: 0.10, d: 3.60, ty: 0.55 },   // 全身
    { n: '6', j1: 0, az: -1.00, el: 0.20, d: 3.60, ty: 0.55 },  // 全身另一侧
    { n: '7', j1: 0, az: 1.78, el: 0.08, d: 3.40, ty: 0.55 },   // 正侧（沿 J2 轴看）
    { n: '8', j1: 0, az: 1.78, el: 0.08, d: 2.20, ty: 0.10 },   // 正侧近景（底座）
  ];
  for (const s of VIEWS) {
    await pg.evaluate((j1, G, az, el, d, ty) => {
      const v = window.__twin;
      v.root.getObjectByName('RIG_J1').rotation.set(0, j1 * Math.PI / 180, 0);
      v.root.getObjectByName('RIG_J2').rotation.set(0.12, 0, 0);
      v.scene.updateMatrixWorld(true);
      v.camera.position.set(
        G.x + Math.sin(az) * d * Math.cos(el),
        G.top + 0.30 + Math.sin(el) * d,
        G.z + Math.cos(az) * d * Math.cos(el));
      v.controls.target.set(G.x, G.top + ty, G.z);
      v.camera.updateProjectionMatrix(); v.controls.update(); v.camera.updateMatrixWorld(true);
    }, s.j1, G, s.az, s.el, s.d, s.ty);
    await new Promise(r => setTimeout(r, 420));
    await pg.screenshot({ path: path.join(ROOT, `_checks/${TAG}_${s.n}.png`), clip: { x: 0, y: 0, width: W, height: H } });
    console.log('shot', s.n);
  }
  await b.close(); server.close();
})();
