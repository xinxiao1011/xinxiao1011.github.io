// 第 112 轮：标签核对 + 带 UI 的整机实景图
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
  await new Promise(r => server.listen(9404, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 600000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1440, height: 900 });
  await pg.goto('http://127.0.0.1:9404/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await wait(1200);
  const lb = await pg.evaluate(() => {
    const out = [];
    window.__twin.scene.traverse(o => {
      if (o.isCSS2DObject && o.element) {
        const t = (o.element.textContent || '').trim().replace(/\s+/g, ' ');
        if (t) out.push(t);
      }
    });
    return out;
  });
  console.log('标签 ' + lb.length + ' 条');
  for (const t of lb) console.log('  · ' + t);
  await pg.screenshot({ path: path.join(ROOT, '_checks', '_c112_live.png') });
  // 局部放大末端放置台
  const box = await pg.evaluate(() => {
    const v = window.__twin, c = v.camera, TH = window.__THREE;
    const tg = new TH.Vector3(-0.50, 2.0, 0.87);
    c.position.copy(new TH.Vector3(0.50, 0.42, 0.78).normalize().multiplyScalar(1.85).add(tg));
    c.up.set(0, 1, 0); c.lookAt(tg);
    c.fov = 2 * Math.atan(0.44 / 1.85) * 180 / Math.PI; c.updateProjectionMatrix();
    v.controls.target.copy(tg); v.controls.update(); v.renderer.render(v.scene, c);
    return true;
  });
  await wait(600);
  await pg.screenshot({ path: path.join(ROOT, '_checks', '_c112_live_zoom.png') });
  console.log('shot ok', box);
  await b.close(); server.close();
})();
