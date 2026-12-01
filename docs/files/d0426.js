// 参数化相机 + 可选跑到「夹取」瞬间，用于对照用户截图的视角看盒格位
// 用法: node box_slot_view.js px,py,pz tx,ty,tz out.png [grab=1] [labels=0]
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => { let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html'; fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); }); });
const pos = process.argv[2].split(',').map(Number);
const tgt = process.argv[3].split(',').map(Number);
const out = process.argv[4] || '_checks/slot_view.png';
const grab = process.argv[5] === 'grab=1';
const labels = process.argv[6] !== 'labels=0';
(async () => {
  await new Promise(r => server.listen(9211, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 900 });
  await pg.goto('http://127.0.0.1:9211/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 700));
  await pg.evaluate(() => {
    const v = window.__twin;
    v.setAutoRotate(false); v.setAnimationPlaying(false);
    document.querySelectorAll('.overlay').forEach(e => e.remove());
  });
  if (grab) {
    await pg.evaluate(() => window.__twin.flowAction.trigger());
    await pg.waitForFunction(() => window.__twin.flowAction.state().seg >= 4, { timeout: 60000, polling: 50 });
    await new Promise(r => setTimeout(r, 750));
  }
  await pg.evaluate((p, t, lab) => {
    const v = window.__twin;
    v.toggleLabels(lab);
    document.querySelectorAll('.overlay').forEach(e => e.remove());
    v.camera.position.set(p[0], p[1], p[2]);
    if (v.controls) { v.controls.target.set(t[0], t[1], t[2]); v.controls.update(); }
    v.camera.lookAt(t[0], t[1], t[2]);
    if (v.renderOnce) v.renderOnce();
  }, pos, tgt, labels);
  await new Promise(r => setTimeout(r, 500));
  await pg.screenshot({ path: path.join(ROOT, out) });
  console.log('saved ' + out);
  await b.close(); server.close();
})();
