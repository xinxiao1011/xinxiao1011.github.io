// 取放动作关键帧特写（标签关闭 + 紧构图）
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
(async () => {
  await new Promise(r => server.listen(9182, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1000, height: 760 });
  await pg.goto('http://127.0.0.1:9182/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 800));
  await pg.evaluate(() => { window.__twin.toggleLabels(false); window.__twin.action.trigger(); });

  const cam = (px, py, pz, dx, dy, dz) => pg.evaluate(([px, py, pz, dx, dy, dz]) => {
    const v = window.__twin, THREE = window.__THREE;
    v.camera.position.set(px + dx, py + dy, pz + dz);
    v.controls.target.set(px, py, pz);
    v.controls.update();
  }, [px, py, pz, dx, dy, dz]);

  // 抓取瞬间（夹爪在传送带取盒）
  await new Promise(r => setTimeout(r, 2150));
  await cam(0.91, 2.05, 0.05, 1.3, 0.7, 1.5);
  await new Promise(r => setTimeout(r, 250));
  await pg.screenshot({ path: path.join(ROOT, '_checks/act_pick_close2.png') });

  // 提升后（盒子被夹起）
  await new Promise(r => setTimeout(r, 1200));
  await cam(0.7, 2.3, 0.2, 1.2, 0.6, 1.3);
  await new Promise(r => setTimeout(r, 250));
  await pg.screenshot({ path: path.join(ROOT, '_checks/act_lift_close2.png') });

  // 放置瞬间（盒子入固定台）
  await new Promise(r => setTimeout(r, 1500));
  await cam(0.11, 2.2, -1.24, -1.1, 0.7, 1.1);
  await new Promise(r => setTimeout(r, 250));
  await pg.screenshot({ path: path.join(ROOT, '_checks/act_place_close2.png') });

  console.log('done');
  await b.close(); server.close();
})();
