// 用「默认视角」的高分辨率渲染，并打印底座顶面中心/回转座下沿的屏幕坐标，便于精确裁剪
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
const W = 1500, H = 1500;
(async () => {
  await new Promise(r => server.listen(9203, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: W, height: H });
  await pg.goto('http://127.0.0.1:9203/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 1000));
  const info = await pg.evaluate((W, H) => {
    const v = window.__twin;
    v.setAnimationPlaying(false); v.setAutoRotate(false);
    const p = [v.camera.position.x, v.camera.position.y, v.camera.position.z];
    const t = [v.controls.target.x, v.controls.target.y, v.controls.target.z];
    const c = v.renderer.domElement;
    c.style.position = 'fixed'; c.style.left = '0'; c.style.top = '0';
    c.style.width = W + 'px'; c.style.height = H + 'px'; c.style.zIndex = '99999';
    v.renderer.setSize(W, H, false); v.camera.aspect = W / H; v.camera.updateProjectionMatrix();
    v.camera.position.set(p[0], p[1], p[2]); v.controls.target.set(t[0], t[1], t[2]);
    v.controls.update(); v.camera.updateMatrixWorld(true);
    // 投影几个关键点
    const proj = (x, y, z) => {
      const q = { x, y, z };
      const v3 = v.camera.position.clone().set(x, y, z).project(v.camera);
      return [Math.round((v3.x + 1) / 2 * W), Math.round((1 - v3.y) / 2 * H)];
    };
    return { cam: p, tgt: t, baseTop: proj(-0.4239, 2.2173, -0.3596), baseBot: proj(-0.4239, 1.659, -0.3596), armTop: proj(-0.4239, 2.85, -0.3596) };
  }, W, H);
  console.log(JSON.stringify(info));
  for (let i = 0; i < 12; i++) await new Promise(r => setTimeout(r, 100));
  await pg.screenshot({ path: path.join(ROOT, '_checks/def_hi.png'), clip: { x: 0, y: 0, width: W, height: H } });
  await b.close(); server.close();
})();
