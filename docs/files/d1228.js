// 盒台正俯视 + 正侧视：一眼数清每格到底有没有盒子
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
  await new Promise(r => server.listen(9236, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'],
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 820 });
  pg.on('pageerror', e => console.log('[pageerror] ' + e.message));
  await pg.goto('http://127.0.0.1:9236/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 800));

  await pg.evaluate(() => {
    const v = window.__twin;
    v.setAutoRotate(false); v.setAnimationPlaying(false); v.toggleLabels(false);
    document.querySelectorAll('.overlay').forEach(e => e.remove());
    // 隐藏顶上的龙门 / 三色灯之类干扰物：只留盒台周围 0.6 m 内的东西看不清，所以不改可见性，
    // 直接把相机放到正上方很近的位置，用窄 FOV 近似正交投影。
    v.camera.fov = 22; v.camera.updateProjectionMatrix();
  });

  const shot = async (name, cx, cy, cz, dx, dy, dz) => {
    await pg.evaluate((cx, cy, cz, dx, dy, dz) => {
      const v = window.__twin;
      v.camera.position.set(cx + dx, cy + dy, cz + dz);
      v.controls.target.set(cx, cy, cz);
      v.controls.update();
    }, cx, cy, cz, dx, dy, dz);
    await new Promise(r => setTimeout(r, 350));
    await pg.screenshot({ path: path.join(ROOT, '_checks/' + name + '.png'), clip: { x: 100, y: 60, width: 1000, height: 620 } });
  };

  // 1) 正俯视（沿 −y 往下看）
  await shot('top_init', 0.11, 2.20, -1.235, 0.001, 1.75, 0.001);
  // 2) 正侧视（沿 −z 往 +z 看，看台面高度层次）
  await shot('side_init', 0.11, 2.15, -1.235, 0.001, 0.30, -1.55);

  // 3) 跑完流程再拍
  await pg.evaluate(() => {
    const fa = window.__twin.flowAction;
    window.__twin.camera.fov = 22; window.__twin.camera.updateProjectionMatrix();
    fa.trigger();
    let g = 0; while (fa.active && g++ < 40000) fa.update(1 / 120);
  });
  await new Promise(r => setTimeout(r, 300));
  await shot('top_end', 0.11, 2.20, -1.235, 0.001, 1.75, 0.001);
  await shot('side_end', 0.11, 2.15, -1.235, 0.001, 0.30, -1.55);
  await shot('top_end_fix', 0.4165, 2.05, 0.1233, 0.001, 1.30, 0.001);

  await b.close(); server.close();
})();
