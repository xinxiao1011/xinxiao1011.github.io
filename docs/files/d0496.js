// 第 112 轮：同机位「装前 / 装后」对比（把 cupSeated 整体隐藏 = 装前）
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.stl': 'model/stl', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d);
  });
});
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  await new Promise(r => server.listen(9408, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 600000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1000, height: 760 });
  await pg.goto('http://127.0.0.1:9408/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await wait(600);
  await pg.evaluate(() => {
    const st = document.createElement('style');
    st.textContent = '#app > *:not(#stage), #stage > *:not(canvas){display:none !important;}';
    document.head.appendChild(st);
    const s = document.getElementById('stage');
    s.style.position = 'fixed'; s.style.left = '0'; s.style.top = '0'; s.style.width = '1000px'; s.style.height = '760px'; s.style.zIndex = '1';
    const v = window.__twin; v.setAnimationPlaying(false); v.setAutoRotate(false);
    try { v.scene.traverse(o => { if (o.isCSS2DObject) o.visible = false; }); } catch (e) { }
    document.querySelectorAll('.overlay,.label3d,.lb').forEach(e => e.remove());
  });
  const TG = [-0.4423, 2.055, 0.8706];
  const shots = [
    ['top', [0.001, 1, 0.001], TG, 0.44, 0.07],
    ['iso', [0.55, 0.85, 0.60], TG, 0.44, 0.085],
    ['front', [0.02, 0.30, 1], TG, 0.60, 0.105],
    ['below', [0.30, -1, 0.42], TG, 0.48, 0.115],
    ['wide', [0.55, 0.40, 0.72], [-0.50, 1.98, 0.868], 1.75, 0.44],
  ];
  for (const state of ['before', 'after']) {
    await pg.evaluate(on => { window.__twin.cupSeated.visible = on; }, state === 'after');
    for (const [nm, d, t, dist, half] of shots) {
      await pg.evaluate((dir, tgt, dd, hh) => {
        const v = window.__twin, c = v.camera, TH = window.__THREE;
        const tg = new TH.Vector3(tgt[0], tgt[1], tgt[2]);
        c.position.copy(new TH.Vector3(dir[0], dir[1], dir[2]).normalize().multiplyScalar(dd).add(tg));
        c.up.set(0, 1, 0); c.lookAt(tg);
        c.fov = 2 * Math.atan(hh / dd) * 180 / Math.PI; c.updateProjectionMatrix();
        v.controls.target.copy(tg); v.controls.update(); v.renderer.render(v.scene, c);
      }, d, t, dist, half);
      await wait(200);
      await pg.screenshot({ path: path.join(ROOT, '_checks', `_cmp112_${state}_${nm}.png`) });
      console.log('shot', state, nm);
    }
  }
  await b.close(); server.close();
})();
