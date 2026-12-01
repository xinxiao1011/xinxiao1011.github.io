// 判断接缝处那道暗带是「阴影」还是「真的缝」：同机位开/关阴影各拍一张
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
const W = 1500, H = 1500;
(async () => {
  await new Promise(r => server.listen(9204, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: W, height: H });
  await pg.goto('http://127.0.0.1:9204/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 1000));
  await pg.evaluate((W, H) => {
    const v = window.__twin;
    v.setAnimationPlaying(false); v.setAutoRotate(false); v.toggleLabels(false);
    const c = v.renderer.domElement;
    c.style.position = 'fixed'; c.style.left = '0'; c.style.top = '0';
    c.style.width = W + 'px'; c.style.height = H + 'px'; c.style.zIndex = '99999';
    v.renderer.setSize(W, H, false); v.camera.aspect = W / H; v.camera.updateProjectionMatrix();
    v.controls.update(); v.camera.updateMatrixWorld(true);
  }, W, H);
  for (const on of [1, 0]) {
    await pg.evaluate(on => {
      const v = window.__twin;
      v.renderer.shadowMap.enabled = !!on;
      v.root.traverse(o => { if (o.isMesh && o.material) { o.material.needsUpdate = true; } });
    }, on);
    await new Promise(r => setTimeout(r, 500));
    await pg.screenshot({ path: path.join(ROOT, '_checks/sh_' + (on ? 'on' : 'off') + '.png'), clip: { x: 0, y: 0, width: W, height: H } });
    console.log('shot shadow', on ? 'on' : 'off');
  }
  await b.close(); server.close();
})();
