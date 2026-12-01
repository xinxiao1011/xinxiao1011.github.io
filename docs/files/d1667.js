// 接缝特写：只留底座+回转座，机位贴近接缝，4 个方位 + 1 个低角度
// node seamshot.js TAG [j1]
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
const TAG = process.argv[2] || 'ss';
const J1 = +(process.argv[3] || 0);
const W = 760, H = 760;
(async () => {
  await new Promise(r => server.listen(9192, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: W, height: H });
  await pg.goto('http://127.0.0.1:9192/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 900));
  const info = await pg.evaluate((W, H, J1) => {
    const v = window.__twin;
    v.setAnimationPlaying(false); v.setAutoRotate(false); v.toggleLabels(false);
    document.querySelectorAll('.panel,.hud,.toolbar,.card-info,.topbar').forEach(e => e.style.display = 'none');
    const c = v.renderer.domElement;
    c.style.position = 'fixed'; c.style.left = '0'; c.style.top = '0';
    c.style.width = W + 'px'; c.style.height = H + 'px'; c.style.zIndex = '99999';
    v.renderer.setSize(W, H, false);
    v.camera.aspect = W / H; v.camera.fov = 24; v.camera.updateProjectionMatrix();
    v.root.getObjectByName('RIG_J1').rotation.set(0, J1 * Math.PI / 180, 0);
    v.scene.updateMatrixWorld(true);
    v.root.traverse(o => { if (o.isMesh && o.userData && o.userData.isBatch) o.visible = false; });
    const keep = new Set(['工作台_工装04', '机械臂_大臂02', 'NECK_FIX']);
    const under = o => { let p = o; while (p) { if (p.name && keep.has(p.name)) return true; p = p.parent; } return false; };
    v.root.traverse(o => {
      if (!o.isMesh || !o.geometry || (o.userData && o.userData.isBatch)) return;
      o.visible = under(o);
    });
    const j = v.root.getObjectByName('RIG_J1').matrixWorld.elements;
    return { jx: j[12], jz: j[14] };
  }, W, H, J1);
  const AX = info.jx, AZ = info.jz, SEAM = 2.2173;
  const VIEWS = [
    { n: 'a', az: 0.0, el: 0.10, d: 1.95 },
    { n: 'b', az: Math.PI / 2, el: 0.10, d: 1.95 },
    { n: 'c', az: Math.PI, el: 0.10, d: 1.95 },
    { n: 'd', az: -Math.PI / 2, el: 0.10, d: 1.95 },
    { n: 'e', az: 0.9, el: 0.52, d: 1.95 },
    { n: 'f', az: -0.4, el: -0.14, d: 2.0 },
  ];
  for (const s of VIEWS) {
    await pg.evaluate((AX, AZ, SEAM, az, el, d) => {
      const v = window.__twin;
      v.camera.position.set(AX + Math.sin(az) * d * Math.cos(el), SEAM + d * Math.sin(el), AZ + Math.cos(az) * d * Math.cos(el));
      v.controls.target.set(AX, SEAM + 0.02, AZ);
      v.camera.updateProjectionMatrix(); v.controls.update(); v.camera.updateMatrixWorld(true);
    }, AX, AZ, SEAM, s.az, s.el, s.d);
    await new Promise(r => setTimeout(r, 330));
    await pg.screenshot({ path: path.join(ROOT, `_checks/${TAG}_${s.n}.png`), clip: { x: 0, y: 0, width: W, height: H } });
  }
  console.log('ok', TAG, 'J1=' + J1);
  await b.close(); server.close();
})();
