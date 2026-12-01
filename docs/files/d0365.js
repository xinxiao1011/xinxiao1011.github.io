// 取放动作关键帧特写截图（抓取瞬间 / 放置瞬间）
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
(async () => {
  await new Promise(r => server.listen(9181, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1000, height: 760 });
  await pg.goto('http://127.0.0.1:9181/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 800));
  await pg.evaluate(() => { window.__twin.action.trigger(); });

  // 抓取瞬间特写（传送带取料点）
  await new Promise(r => setTimeout(r, 2200));
  await pg.evaluate(() => {
    const v = window.__twin, THREE = window.__THREE;
    const p = new THREE.Vector3(0.91, 2.1, 0.05);
    v.camera.position.set(p.x + 1.2, p.y + 0.9, p.z + 1.6);
    v.controls.target.set(p.x, p.y, p.z);
    v.controls.update();
  });
  await new Promise(r => setTimeout(r, 200));
  await pg.screenshot({ path: path.join(ROOT, '_checks/act_pick_close.png') });

  // 放置瞬间特写（固定台盒位）
  await new Promise(r => setTimeout(r, 2800));
  await pg.evaluate(() => {
    const v = window.__twin, THREE = window.__THREE;
    const p = new THREE.Vector3(0.11, 2.2, -1.24);
    v.camera.position.set(p.x - 1.3, p.y + 1.0, p.z + 1.4);
    v.controls.target.set(p.x, p.y, p.z);
    v.controls.update();
  });
  await new Promise(r => setTimeout(r, 200));
  await pg.screenshot({ path: path.join(ROOT, '_checks/act_place_close.png') });

  // 完成后盒子停在固定台的近景
  await new Promise(r => setTimeout(r, 4200));
  await pg.screenshot({ path: path.join(ROOT, '_checks/act_done_close.png') });

  console.log('done');
  await b.close(); server.close();
})();
