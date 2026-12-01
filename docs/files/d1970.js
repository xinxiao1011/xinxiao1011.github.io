const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream' }); s.end(d); });
});
(async () => {
  await new Promise(r => server.listen(8994, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 900 });
  const errs = []; pg.on('pageerror', e => errs.push(String(e)));
  await pg.goto('http://127.0.0.1:8994/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 900));
  const cam = [0.62, -1.74, 1.34], tgt = [0.55, -1.16, 1.10];
  await pg.evaluate((cam, tgt) => {
    const v = window.__twin, s = v.normalizeScale, p = v.root.position;
    v.animActions.forEach(a => { a.paused = false; a.play(); });
    v.mixer.setTime(0);
    v.animActions.forEach(a => { a.paused = true; });
    v.scene.updateMatrixWorld(true);
    const cv = b => [p.x + b[0] * s, p.y + b[2] * s, p.z - b[1] * s];
    const C = cv(cam), T = cv(tgt);
    v.controls.minDistance = 0.05;
    v.camera.position.set(C[0], C[1], C[2]);
    v.controls.target.set(T[0], T[1], T[2]);
    v.camera.updateProjectionMatrix(); v.controls.update();
  }, cam, tgt);
  await new Promise(r => setTimeout(r, 600));
  // 悬停到画面中几个点，读提示文字
  for (const [x, y] of [[540, 470], [700, 330], [330, 640], [620, 600]]) {
    await pg.mouse.move(x - 3, y - 3); await pg.mouse.move(x, y);
    await new Promise(r => setTimeout(r, 260));
    const t = await pg.evaluate(() => {
      const els = [...document.querySelectorAll('div')].filter(d => /^工作台_|^机械臂_|^补_|^工件_/.test(d.textContent || ''));
      return els.map(d => d.textContent).join('|') || '(none)';
    });
    console.log('HOVER', x, y, '->', t);
  }
  await pg.mouse.move(540, 470); await new Promise(r => setTimeout(r, 300));
  await pg.screenshot({ path: path.join(ROOT, '_checks', 'k_tip.png') });
  console.log('ERR', errs.join(' ; ') || 'none');
  await b.close(); server.close();
})();
