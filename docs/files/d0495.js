// 确定性特写：手动逐帧推进流程并冻结在指定 (seg, local)，再摆相机拍摄。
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
  await new Promise(r => server.listen(9237, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'],
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 900 });
  pg.on('pageerror', e => console.log('[pageerror] ' + e.message));
  await pg.goto('http://127.0.0.1:9237/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await pg.evaluate(() => {
    const v = window.__twin;
    v.setAutoRotate(false); v.setAnimationPlaying(false); v.toggleLabels(false);
    document.querySelectorAll('.overlay').forEach(e => e.remove());
    v.flowAction.trigger();
    window.__orig = v.flowAction.update.bind(v.flowAction);
  });

  const shots = [
    // [seg, local, name, dx, dy, dz]  —— 夹爪开合轴 = 世界 X，故从 +Z 正视最能看出夹板与盒侧的缝
    [4, 0.90, 'v_src_grip_front', 0.00, 0.02, 0.46],
    [4, 0.90, 'v_src_grip_top', 0.02, 0.50, 0.02],
    [4, 0.90, 'v_src_grip_iso', 0.42, 0.20, 0.42],
    [7, 0.90, 'v_belt_place_front', 0.00, 0.02, 0.46],
    [8, 0.50, 'v_belt_free_front', 0.00, 0.02, 0.46],
    [13, 0.90, 'v_fix_place_front', 0.00, 0.02, 0.46],
    [14, 0.50, 'v_fix_free_front', 0.00, 0.02, 0.46],
  ];
  for (const [seg, loc, name, dx, dy, dz] of shots) {
    const info = await pg.evaluate((seg, loc, dx, dy, dz) => {
      const v = window.__twin, THREE = window.__THREE, fa = v.flowAction;
      fa.update = window.__orig;                 // 解冻，继续推进
      let g = 0;
      while (g++ < 30000) {
        const st = fa.state();
        if (!st.active) break;
        if (st.seg === seg && st.local >= loc) break;
        fa.update(1 / 500);
      }
      const st = fa.state();
      fa.update = () => {};                      // 冻结
      const c = new THREE.Box3().setFromObject(fa.box).getCenter(new THREE.Vector3());
      v.camera.position.set(c.x + dx, c.y + dy, c.z + dz);
      v.controls.target.copy(c);
      v.controls.update();
      return `seg=${st.seg} local=${st.local.toFixed(3)} box=(${c.x.toFixed(3)},${c.y.toFixed(3)},${c.z.toFixed(3)})`;
    }, seg, loc, dx, dy, dz);
    await new Promise(r => setTimeout(r, 220));
    await pg.screenshot({ path: path.join(ROOT, '_checks/' + name + '.png') });
    console.log(name.padEnd(20) + info);
  }
  await b.close(); server.close();
})();
