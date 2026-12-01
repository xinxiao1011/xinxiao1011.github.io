// 第 108 轮：按屏幕像素反查命中的网格（在指定机位下）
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
  await new Promise(r => server.listen(9383, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 600000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1000, height: 820 });
  await pg.goto('http://127.0.0.1:9383/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await wait(500);
  await pg.evaluate(() => {
    const st = document.createElement('style');
    st.textContent = '#app > *:not(#stage), #stage > *:not(canvas){display:none !important;}';
    document.head.appendChild(st);
    const s = document.getElementById('stage');
    s.style.position = 'fixed'; s.style.left = '0'; s.style.top = '0'; s.style.width = '1000px'; s.style.height = '820px'; s.style.zIndex = '1';
    const v = window.__twin; v.setAnimationPlaying(false); v.setAutoRotate(false);
    try { v.scene.traverse(o => { if (o.isCSS2DObject) o.visible = false; }); } catch (e) { }
    document.querySelectorAll('.overlay,.label3d,.lb').forEach(e => e.remove());
  });
  const shots = JSON.parse(process.argv[2]);
  for (const s of shots) {
    const r = await pg.evaluate((cfg) => {
      const v = window.__twin, c = v.camera, TH = window.__THREE;
      const tg = new TH.Vector3(cfg.t[0], cfg.t[1], cfg.t[2]);
      c.position.copy(new TH.Vector3(cfg.d[0], cfg.d[1], cfg.d[2]).normalize().multiplyScalar(1.6).add(tg));
      c.up.set(0, 1, 0); c.lookAt(tg);
      c.fov = 2 * Math.atan(cfg.h / 1.6) * 180 / Math.PI; c.updateProjectionMatrix();
      v.controls.target.copy(tg); v.controls.update(); v.renderer.render(v.scene, c);
      c.updateMatrixWorld();
      const out = [];
      const rc = new TH.Raycaster();
      for (const [px, py] of cfg.px) {
        const ndc = new TH.Vector2(px / 1000 * 2 - 1, -(py / 820 * 2 - 1));
        rc.setFromCamera(ndc, c);
        const hits = rc.intersectObjects(v.scene.children, true).filter(x => x.object.isMesh && x.object.visible);
        const h = hits[0];
        out.push(h ? { px, py, name: h.object.name, cn: h.object.userData.cn || '', mat: (h.object.material && h.object.material.name) || '',
          pt: [h.point.x, h.point.y, h.point.z].map(x => +x.toFixed(4)), dist: +h.distance.toFixed(3) } : { px, py, name: '（空）' });
      }
      return out;
    }, s);
    console.log('--- shot', s.nm);
    for (const x of r) console.log(JSON.stringify(x));
  }
  await b.close(); server.close();
})();
