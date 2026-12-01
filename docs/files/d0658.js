// 全程巡检：在指定 seg 抓帧，看大角度回转、放带、放固定台有没有穿模
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => { let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html'; fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); }); });
(async () => {
  await new Promise(r => server.listen(9212, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1000, height: 800 });
  await pg.goto('http://127.0.0.1:9212/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await pg.evaluate(() => {
    const v = window.__twin;
    v.setAutoRotate(false); v.setAnimationPlaying(false); v.toggleLabels(false);
    document.querySelectorAll('.overlay').forEach(e => e.remove());
    v.flowAction.trigger();
  });
  const shots = [[3, 0.5, 'swing'], [7, 0.95, 'belt'], [13, 0.95, 'fixture'], [17, 0.9, 'home']];
  for (const [seg, loc, name] of shots) {
    await pg.waitForFunction((s, l) => { const st = window.__twin.flowAction.state(); return st.seg > s || (st.seg === s && st.local >= l); }, { timeout: 60000, polling: 30 }, seg, loc);
    await new Promise(r => setTimeout(r, 120));
    await pg.screenshot({ path: path.join(ROOT, '_checks/flow63_' + name + '.png') });
    console.log('shot ' + name + ' seg=' + seg);
  }
  await b.close(); server.close();
})();
