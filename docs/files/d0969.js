// 第三格夹取瞬间特写（逐帧推进后冻结）
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    s.end(d);
  });
});
(async () => {
  await new Promise(r => server.listen(9251, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 800 });
  pg.on('pageerror', e => console.log('[pageerror] ' + e.message));
  await pg.goto('http://127.0.0.1:9251/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 900));

  const info = await pg.evaluate(() => {
    const v = window.__twin;
    v.setAutoRotate(false); v.setAnimationPlaying(false); v.toggleLabels(false);
    document.querySelectorAll('.overlay').forEach(e => e.remove());
    v.camera.fov = 30; v.camera.updateProjectionMatrix();
    const fa = v.flowAction;
    fa.reset(); fa.trigger();
    let g = 0;
    while (g++ < 40000) {
      const st = fa.state();
      if (!st.active) break;
      if (st.seg === 4 && st.local >= 0.90) break;
      fa.update(1 / 600);
    }
    const st = fa.state();
    fa.update = () => {};
    return `seg=${st.seg} local=${st.local.toFixed(3)}`;
  });
  console.log(info);

  const go = async (name, pos, tgt) => {
    await pg.evaluate((pos, tgt) => {
      const v = window.__twin;
      v.camera.position.set(...pos); v.controls.target.set(...tgt); v.controls.update();
    }, pos, tgt);
    await new Promise(r => setTimeout(r, 400));
    await pg.screenshot({ path: path.join(ROOT, '_checks/' + name + '.png') });
  };
  await go('p68_pick_front', [-0.0802, 2.20, -0.62], [-0.0802, 2.10, -1.235]);
  await go('p68_pick_iso', [-0.0802 + 0.42, 2.34, -1.235 + 0.46], [-0.0802, 2.09, -1.235]);
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
