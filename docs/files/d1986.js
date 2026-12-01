// 下料机械手重建后的多角度巡检截图
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => { let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html'; fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); }); });

const SHOTS = {
  front:  { p: [0.58, 2.46, 0.98], t: [0.95, 2.10, 2.19], zoom: 1.0 },   // 正面（−z 看过去，接近实拍 2/3）
  side:   { p: [1.75, 2.30, 1.55], t: [0.95, 2.10, 2.20], zoom: 1.0 },   // 右前侧
  top:    { p: [0.80, 2.95, 1.42], t: [0.95, 2.12, 2.20], zoom: 1.0 },   // 俯视（看悬臂与滑台）
  grip:   { p: [0.78, 2.05, 1.72], t: [0.95, 1.98, 2.14], zoom: 1.0 },   // 末端夹爪近景
  col:    { p: [0.74, 2.20, 1.55], t: [0.92, 2.05, 2.16], zoom: 1.0 },   // 立柱与端子排
};
const NAME = process.argv[2] || 'front';
const LABELS = process.argv[3] === 'labels';
const OUT = process.argv[4] || ('_checks/unload_' + NAME + (LABELS ? '_lb' : '') + '.png');
const S = SHOTS[NAME] || null;
(async () => {
  await new Promise(r => server.listen(9221, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1000, height: 820 });
  pg.on('pageerror', e => console.log('[pageerror] ' + e.message));
  pg.on('console', m => { const t = m.text(); if (/Twin|Unload|缺失/.test(t)) console.log('[page] ' + t); });
  await pg.goto('http://127.0.0.1:9221/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 600));
  await pg.evaluate((S, lab) => {
    const v = window.__twin;
    v.setAutoRotate(false); v.setAnimationPlaying(false); v.toggleLabels(lab);
    document.querySelectorAll('.overlay').forEach(e => e.remove());
    if (S) {
      v.camera.position.set(S.p[0], S.p[1], S.p[2]);
      if (v.controls) { v.controls.target.set(S.t[0], S.t[1], S.t[2]); v.controls.update(); }
      v.camera.lookAt(S.t[0], S.t[1], S.t[2]);
    }
  }, S, LABELS);
  await new Promise(r => setTimeout(r, 500));
  await pg.evaluate(() => document.querySelectorAll('.overlay').forEach(e => e.remove()));
  await pg.screenshot({ path: path.join(ROOT, OUT) });
  console.log('saved ' + OUT);
  await b.close(); server.close();
})();
