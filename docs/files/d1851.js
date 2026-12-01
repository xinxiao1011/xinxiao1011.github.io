const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
(async () => {
  await new Promise(r => server.listen(8999, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 900 });
  const errs = [];
  pg.on('pageerror', e => errs.push('PAGEERROR ' + e.message));
  pg.on('console', m => { if (m.type() === 'error') errs.push('CONSOLE ' + m.text()); });
  await pg.goto('http://127.0.0.1:8999/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 800));

  // 动画播放中的第 120 帧
  await pg.evaluate(() => {
    const v = window.__twin;
    v.animActions.forEach(a => { a.paused = false; a.play(); });
    v.mixer.setTime(0);
    v.animActions.forEach(a => { a.paused = true; });
    v.mixer.setTime(120 / 30);
    v.scene.updateMatrixWorld(true);
    v.resetView();
  });
  await new Promise(r => setTimeout(r, 600));
  await pg.screenshot({ path: path.join(ROOT, '_checks', 'lab_t120.png') });

  // 点击"标签"按钮关闭
  await pg.click('#btn-label');
  await new Promise(r => setTimeout(r, 400));
  const off = await pg.evaluate(() => ({
    visible: window.__twin.labelsVisible,
    display: window.__twin.labelLayer.style.display,
    btn: document.getElementById('btn-label').className,
  }));
  await pg.screenshot({ path: path.join(ROOT, '_checks', 'lab_off.png') });

  await pg.click('#btn-label');
  await new Promise(r => setTimeout(r, 400));
  const on = await pg.evaluate(() => ({
    visible: window.__twin.labelsVisible,
    display: window.__twin.labelLayer.style.display,
    btn: document.getElementById('btn-label').className,
  }));
  console.log('OFF', JSON.stringify(off));
  console.log('ON ', JSON.stringify(on));
  console.log('ERR', errs.length ? errs.join(' | ') : 'none');
  await b.close(); server.close();
})();
