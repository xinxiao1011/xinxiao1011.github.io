// 第 103 轮：三色灯标签（锚点随顶盖上移 640 mm）有没有跑位 / 与别的标签重叠
// node tools/qa/_lamp103_label.js
const puppeteer = require('puppeteer-core'), http = require('http'), path = require('path'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d);
  });
});
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  await new Promise(r => server.listen(9330, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 900000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: +(process.argv[3]||1400), height: +(process.argv[4]||900) });
  const HMM = +(process.argv[2] || 578);
  await pg.evaluateOnNewDocument((h) => { window.__LAMP_H_MM = h; }, HMM);
  await pg.goto('http://127.0.0.1:9330/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await wait(1500);
  const out = await pg.evaluate(() => {
    const els = [...document.querySelectorAll('.lb')].map(e => {
      const r = e.getBoundingClientRect();
      return { t: (e.textContent || '').trim().slice(0, 12), x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), vis: getComputedStyle(e).display !== 'none' };
    });
    // 重叠检测
    const ov = [];
    for (let i = 0; i < els.length; i++) for (let j = i + 1; j < els.length; j++) {
      const a = els[i], b = els[j];
      if (!a.vis || !b.vis) continue;
      if (a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h) ov.push(a.t + ' × ' + b.t);
    }
    const lamp = els.find(e => e.t.indexOf('三色灯') >= 0);
    return { count: els.length, els, lamp, overlaps: ov, lampNear: els.filter(e => Math.abs(e.x - (lamp ? lamp.x : -999)) < 160).map(e => e.t + '@' + e.x + ',' + e.y) };
  });
  console.log(JSON.stringify(out, null, 1));
  await pg.screenshot({ path: path.join(ROOT, '_checks/_l103_labels.png') });
  await b.close(); server.close();
})();
