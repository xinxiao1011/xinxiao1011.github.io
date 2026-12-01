// 第 103 轮：同一机位下「增高前 / 增高后」的整站与灯特写（两页共用同一相机参数）
// node tools/qa/_lamp103_pair.js
const puppeteer = require('puppeteer-core'), http = require('http'), path = require('path'), fs = require('fs');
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
const W = 1000, H = 850;
(async () => {
  await new Promise(r => server.listen(9327, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 900000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const open = async (hmm) => {
    const p = await b.newPage(); await p.setViewport({ width: W, height: H });
    await p.evaluateOnNewDocument((h) => { window.__LAMP_H_MM = h; }, hmm);
    await p.goto('http://127.0.0.1:9327/index.html?v=' + Date.now(), { waitUntil: 'load' });
    await p.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
    await wait(900);
    await p.evaluate(() => {
      const st = document.createElement('style');
      st.textContent = '#app > *:not(#stage), #stage > *:not(canvas) { display:none !important; }';
      document.head.appendChild(st);
      const stage = document.getElementById('stage');
      if (stage) { stage.style.position = 'fixed'; stage.style.left = '0'; stage.style.top = '0'; stage.style.width = '1000px'; stage.style.height = '850px'; stage.style.zIndex = '1'; }
      const v = window.__twin;
      v.setAnimationPlaying(false); v.setAutoRotate(false);
      try { v.scene.traverse(o => { if (o.isCSS2DObject) o.visible = false; }); } catch (e) { }
      document.querySelectorAll('.overlay').forEach(e => e.remove());
      document.querySelectorAll('.label3d').forEach(e => { e.style.display = 'none'; });
    });
    return p;
  };
  const cam = async (p, pos, tgt, fov) => {
    await p.evaluate((pp, t, f) => {
      const v = window.__twin, c = v.camera;
      c.fov = f; c.updateProjectionMatrix();
      c.position.set(pp[0], pp[1], pp[2]);
      v.controls.target.set(t[0], t[1], t[2]); v.controls.update();
      c.lookAt(t[0], t[1], t[2]); c.updateMatrixWorld(true);
      v.renderer.render(v.scene, v.camera);
    }, pos, tgt, fov);
    await wait(350);
  };
  const shot = async (p, name) => { await p.screenshot({ path: path.join(OUT, name + '.png') }); console.log('  ' + name); };

  // 先用「增高后」那一页算一次默认机位，之后两页都用这组固定参数
  let pg = await open(578);
  const ref = await pg.evaluate(() => {
    const THREE = window.__THREE, v = window.__twin;
    v.resetView();
    return { pos: v.camera.position.toArray(), tgt: v.controls.target.toArray() };
  });
  console.log('ref cam ' + JSON.stringify(ref));
  await cam(pg, ref.pos, ref.tgt, 45);
  await shot(pg, '_l103_after_full');
  await cam(pg, [1.55, 2.78, -0.02], [-0.60, 2.28, -2.05], 32);
  await shot(pg, '_l103_after_side');
  await pg.close();

  pg = await open(311);
  await cam(pg, ref.pos, ref.tgt, 45);
  await shot(pg, '_l103_before_full');
  await cam(pg, [1.55, 2.78, -0.02], [-0.60, 2.28, -2.05], 32);
  await shot(pg, '_l103_before_side');
  const d = await pg.evaluate(() => window.__twin.lampDrop);
  console.log('before drop ' + JSON.stringify(d));
  await pg.close();

  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
