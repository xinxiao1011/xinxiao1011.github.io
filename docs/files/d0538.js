// 第 104 轮：分层隔离出图（A=只留 BATCH / B=BATCH 隐藏只留独立件 / C=隐藏吸盘）
// node tools/qa/_cup104_iso.js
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
  await new Promise(r => server.listen(9337, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 600000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1000, height: 900 });
  const errs = []; pg.on('pageerror', e => errs.push('[pageerror] ' + e.message));
  await pg.goto('http://127.0.0.1:9337/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await wait(600);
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

  // 列出吸盘位附近 y>2.12 的所有 mesh（不限 BATCH）
  const list = await pg.evaluate(() => {
    const THREE = window.__THREE, v = window.__twin;
    v.root.updateMatrixWorld(true);
    const AX = -0.4425, AZ = 0.871, out = [];
    v.root.traverse(o => {
      if (!o.isMesh) return;
      const bb = new THREE.Box3().setFromObject(o);
      const cx = (bb.min.x + bb.max.x) / 2, cz = (bb.min.z + bb.max.z) / 2;
      if (Math.hypot(cx - AX, cz - AZ) > 0.22) return;
      if (bb.max.y < 2.10) return;
      out.push({
        n: o.name, batch: /^BATCH_/.test(o.name),
        x: [+bb.min.x.toFixed(3), +bb.max.x.toFixed(3)],
        y: [+bb.min.y.toFixed(4), +bb.max.y.toFixed(4)],
        z: [+bb.min.z.toFixed(3), +bb.max.z.toFixed(3)],
        verts: o.geometry.attributes.position ? o.geometry.attributes.position.count : 0,
      });
    });
    return out;
  });
  console.log('--- meshes near cup, y>2.10 ---');
  for (const m of list) console.log(JSON.stringify(m));

  const cam = async (pos, tgt, fov) => {
    await pg.evaluate((pp, t, f) => {
      const v = window.__twin, c = v.camera;
      c.fov = f; c.updateProjectionMatrix();
      c.position.set(pp[0], pp[1], pp[2]);
      v.controls.target.set(t[0], t[1], t[2]); v.controls.update();
      c.lookAt(t[0], t[1], t[2]); c.updateMatrixWorld(true);
      v.renderer.render(v.scene, v.camera);
    }, pos, tgt, fov);
    await wait(300);
  };
  const shot = async n => { await pg.screenshot({ path: path.join(OUT, '_c104i_' + n + '.png') }); };
  const A = [-0.4425, 0.871];
  const P = [A[0] + 0.135, 2.345, A[1] - 0.185], T = [A[0], 2.062, A[1]];

  await cam(P, T, 22); await shot('all');

  // A：隐藏非 BATCH（吸盘也会消失）
  await pg.evaluate(() => {
    window.__twin.root.traverse(o => { if (o.isMesh && !/^BATCH_/.test(o.name)) o.visible = false; });
  });
  await cam(P, T, 22); await shot('onlyBatch');

  // B：只留非 BATCH
  await pg.evaluate(() => {
    window.__twin.root.traverse(o => { if (o.isMesh) o.visible = /^BATCH_/.test(o.name) ? false : true; });
  });
  await cam(P, T, 22); await shot('onlyIndep');

  // C：全显示，隐藏吸盘
  await pg.evaluate(() => {
    window.__twin.root.traverse(o => { if (o.isMesh) o.visible = true; });
    const vac = window.__twin.flowAction.vac; if (vac) vac.visible = false;
  });
  await cam(P, T, 22); await shot('noCup');

  if (errs.length) console.log(errs.join('\n'));
  await b.close(); server.close();
})();
