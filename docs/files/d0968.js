// 在指定机位对若干屏幕像素做拾取（走 viewer 自带的 hover 命中），打印命中的零件名
// node pick4.js <az> <el> <d> "[[x,y],…]"
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
const W = 900, H = 820;
const az = parseFloat(process.argv[2]), el = parseFloat(process.argv[3]), d = parseFloat(process.argv[4]);
const PIX = JSON.parse(process.argv[5]);
(async () => {
  await new Promise(r => server.listen(9202, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: W, height: H });
  await pg.goto('http://127.0.0.1:9202/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 900));
  await pg.evaluate((W, H, AX, AZ, TOP, az, el, d) => {
    const v = window.__twin;
    v.setAnimationPlaying(false); v.setAutoRotate(false); v.toggleLabels(false);
    const c = v.renderer.domElement;
    c.style.position = 'fixed'; c.style.left = '0'; c.style.top = '0';
    c.style.width = W + 'px'; c.style.height = H + 'px'; c.style.zIndex = '99999';
    v.renderer.setSize(W, H, false); v.camera.aspect = W / H; v.camera.updateProjectionMatrix();
    v.camera.position.set(AX + Math.sin(az) * d * Math.cos(el), TOP + 0.28 + Math.sin(el) * d, AZ + Math.cos(az) * d * Math.cos(el));
    v.controls.target.set(AX, TOP + 0.26, AZ);
    v.controls.update(); v.camera.updateMatrixWorld(true); v.scene.updateMatrixWorld(true);
  }, W, H, -0.4239, -0.3596, 2.2173, az, el, d);
  for (const [x, y] of PIX) {
    const nm = await pg.evaluate(async (x, y) => {
      const v = window.__twin, el = v.renderer.domElement;
      el.dispatchEvent(new PointerEvent('pointermove', { clientX: x, clientY: y, bubbles: true }));
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
      return v.hoverTip ? (v.hoverTip.style.display === 'none' ? '(空)' : v.hoverTip.textContent) : '(无 tip)';
    }, x, y);
    console.log(`(${x},${y}) ->`, nm);
  }
  await b.close(); server.close();
})();
