// 第 104 轮：真实材质近景（仰视 / 斜视 / 侧视），看固定盘是否贴合、还有没有残片
// node tools/qa/_cup104_shot.js
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d);
  });
});
const wait = ms => new Promise(r => setTimeout(r, ms));
const OUT = path.join(ROOT, '_checks');
(async () => {
  await new Promise(r => server.listen(9335, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 600000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1000, height: 900 });
  const errs = []; pg.on('pageerror', e => errs.push('[pageerror] ' + e.message));
  await pg.goto('http://127.0.0.1:9335/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await wait(700);
  await pg.evaluate(() => {
    const st = document.createElement('style');
    st.textContent = '#app > *:not(#stage), #stage > *:not(canvas) { display:none !important; }';
    document.head.appendChild(st);
    const stage = document.getElementById('stage');
    if (stage) { stage.style.position = 'fixed'; stage.style.left = '0'; stage.style.top = '0'; stage.style.width = '1000px'; stage.style.height = '900px'; stage.style.zIndex = '1'; }
    const v = window.__twin; v.setAnimationPlaying(false); v.setAutoRotate(false);
    try { v.scene.traverse(o => { if (o.isCSS2DObject) o.visible = false; }); } catch (e) { }
    document.querySelectorAll('.overlay').forEach(e => e.remove());
    document.querySelectorAll('.label3d, .lb').forEach(e => { e.style.display = 'none'; });
  });

  const cam = async (pos, tgt, fov) => {
    await pg.evaluate((pp, t, f) => {
      const v = window.__twin, c = v.camera;
      c.fov = f; c.updateProjectionMatrix();
      c.position.set(pp[0], pp[1], pp[2]);
      v.controls.target.set(t[0], t[1], t[2]); v.controls.update();
      c.lookAt(t[0], t[1], t[2]); c.updateMatrixWorld(true);
      v.renderer.render(v.scene, v.camera);
    }, pos, tgt, fov);
    await wait(320);
  };
  const shot = async n => { await pg.screenshot({ path: path.join(OUT, '_c104s_' + n + '.png') }); };

  const A = [-0.4425, 0.871];
  // 仰视（用户 image#2 的角度）
  await cam([A[0] + 0.015, 1.62, A[1] + 0.02], [A[0], 2.015, A[1]], 24); await shot('under');
  // 斜上（用户 image#1 / #3 的角度）
  await cam([A[0] + 0.135, 2.345, A[1] - 0.185], [A[0], 2.062, A[1]], 22); await shot('top');
  // 侧视平看
  await cam([A[0] + 0.008, 2.020, A[1] - 0.40], [A[0], 2.020, A[1]], 22); await shot('side');
  // 45° 斜看（看边缘有无缝）
  await cam([A[0] + 0.36, 2.26, A[1] - 0.30], [A[0], 2.005, A[1]], 24); await shot('iso');
  // 整体（默认视角）
  await cam([1.30, 3.15, -1.55], [-0.10, 1.95, 0.55], 38); await shot('full');

  // 数据核对
  const d = await pg.evaluate(() => {
    const THREE = window.__THREE, v = window.__twin;
    const vac = v.flowAction.vac;
    v.root.updateMatrixWorld(true);
    const bb = new THREE.Box3().setFromObject(vac);
    const m = [];
    vac.traverse(o => { if (o.isMesh) { const q = new THREE.Box3().setFromObject(o); m.push({ n: o.name, y: [+q.min.y.toFixed(4), +q.max.y.toFixed(4)], x: [+q.min.x.toFixed(4), +q.max.x.toFixed(4)], z: [+q.min.z.toFixed(4), +q.max.z.toFixed(4)] }); } });
    return { bb: { x: [+bb.min.x.toFixed(4), +bb.max.x.toFixed(4)], y: [+bb.min.y.toFixed(4), +bb.max.y.toFixed(4)], z: [+bb.min.z.toFixed(4), +bb.max.z.toFixed(4)] }, meshes: m, pos: vac.position.toArray().map(n => +n.toFixed(4)) };
  });
  console.log(JSON.stringify(d));
  if (errs.length) console.log(errs.join('\n'));
  await b.close(); server.close();
})();
