// 近距 3/4 与正侧视角，确认夹板包在盒子外侧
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
  await new Promise(r => server.listen(9239, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'],
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1100, height: 850 });
  pg.on('pageerror', e => console.log('[pageerror] ' + e.message));
  await pg.goto('http://127.0.0.1:9239/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await pg.evaluate(() => {
    const v = window.__twin;
    v.setAutoRotate(false); v.setAnimationPlaying(false); v.toggleLabels(false);
    document.querySelectorAll('.overlay').forEach(e => e.remove());
    v.flowAction.trigger();
    window.__orig = v.flowAction.update.bind(v.flowAction);
  });

  // 停到指定 seg，摆 3/4 近距相机
  const shots = [
    [4, 0.90, 'z_src_q', 0.16, 0.08, 0.18],
    [4, 0.90, 'z_src_side', 0.30, 0.04, 0.02],
    [7, 0.90, 'z_belt_q', 0.16, 0.08, 0.18],
    [13, 0.90, 'z_fix_q', 0.16, 0.08, 0.18],
  ];
  for (const [seg, loc, name, dx, dy, dz] of shots) {
    const info = await pg.evaluate((seg, loc, dx, dy, dz) => {
      const v = window.__twin, THREE = window.__THREE, fa = v.flowAction;
      fa.update = window.__orig;
      let g = 0;
      while (g++ < 30000) {
        const st = fa.state();
        if (!st.active) break;
        if (st.seg === seg && st.local >= loc) break;
        fa.update(1 / 500);
      }
      const st = fa.state();
      fa.update = () => {};
      const c = new THREE.Box3().setFromObject(fa.box).getCenter(new THREE.Vector3());
      v.camera.position.set(c.x + dx, c.y + dy, c.z + dz);
      v.controls.target.copy(c);
      v.controls.update();
      return `seg=${st.seg} local=${st.local.toFixed(3)}`;
    }, seg, loc, dx, dy, dz);
    await new Promise(r => setTimeout(r, 220));
    await pg.screenshot({ path: path.join(ROOT, '_checks/' + name + '.png') });
    console.log(name.padEnd(14) + info);
  }
  await b.close(); server.close();
})();
