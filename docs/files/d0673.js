/* 定点特写：把相机对准给定世界点，截图后裁到画布中心区域
 * 用法: node tools/qa/focus_shot.js cx,cy,cz  dx,dy,dz  out.png [zoom]
 *   c=目标点, d=相机相对目标的偏移
 */
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => { let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html'; fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); }); });
const C = process.argv[2].split(',').map(Number);
const D = process.argv[3].split(',').map(Number);
const OUT = process.argv[4] || '_checks/focus.png';
const SEAT = process.argv[5] || 'idle';       // idle | belt | fix | hold
(async () => {
  await new Promise(r => server.listen(9249, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1100, height: 900 });
  await pg.goto('http://127.0.0.1:9249/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await pg.evaluate(() => { const v = window.__twin; v.setAutoRotate(false); v.setAnimationPlaying(false); v.toggleLabels(false); document.querySelectorAll('.overlay').forEach(e => e.remove()); });
  if (SEAT !== 'idle') {
    await pg.evaluate(() => window.__twin.flowAction.trigger());
    const seg = { belt: 8, fix: 14, hold: 5 }[SEAT];
    await pg.waitForFunction((s) => { const st = window.__twin.flowAction.state(); return st.seg >= s; }, { timeout: 90000, polling: 20 }, seg);
    if (SEAT === 'hold') await pg.evaluate(() => { window.__twin.flowAction.active = false; });
    await new Promise(r => setTimeout(r, 250));
  }
  await pg.evaluate((c, d) => {
    const v = window.__twin;
    v.camera.position.set(c[0] + d[0], c[1] + d[1], c[2] + d[2]);
    if (v.controls) { v.controls.target.set(c[0], c[1], c[2]); v.controls.update(); }
    v.camera.lookAt(c[0], c[1], c[2]);
  }, C, D);
  await new Promise(r => setTimeout(r, 500));
  const rect = await pg.evaluate(() => { const r = window.__twin.renderer.domElement.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; });
  await pg.screenshot({ path: path.join(ROOT, OUT) });
  console.log('canvas rect ' + JSON.stringify(rect));
  fs.writeFileSync(path.join(ROOT, '_checks/last_rect.json'), JSON.stringify(rect));
  await b.close(); server.close();
})();
