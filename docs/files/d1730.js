/**
 * 第 136 轮：新落点的出图 —— 俯视 / 斜视 / 角部特写 / 底缝。
 * 盒子已由流程一真实跑到第 14 段（不是手摆），所有图都是动画真实状态。
 */
const puppeteer = require('puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = process.cwd();
const PORT = 9577;
const MIME = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css',
  '.glb': 'model/gltf-binary', '.wasm': 'application/wasm',
  '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml', '.hdr': 'application/octet-stream',
};
const srv = http.createServer((q, r) => {
  let u = decodeURIComponent(q.url.split('?')[0]);
  if (u === '/') u = '/index.html';
  fs.readFile(path.join(ROOT, u), (e, d) => {
    if (e) { r.writeHead(404); return r.end('nf'); }
    r.writeHead(200, { 'Content-Type': MIME[path.extname(u)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    r.end(d);
  });
});
const OUT = 'tools/qa/_scratch/round136';
fs.mkdirSync(OUT, { recursive: true });

(async () => {
  await new Promise(r => srv.listen(PORT, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new',
    args: ['--no-sandbox', '--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'],
  });
  const pg = await b.newPage();
  await pg.setViewport({ width: 1400, height: 900, deviceScaleFactor: 2 });
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 3000));

  await pg.evaluate(() => {
    const v = window.__twin, fa = v.flowAction;
    fa.trigger();
    let n = 0;
    while (n < 6000 && !(fa.stage === 0 && fa.seg >= 14)) { fa.update(1 / 60); n++; }
    // 收爪抬起来一点，别让夹爪挡视线
    while (n < 8000 && !(fa.stage === 0 && fa.seg >= 15)) { fa.update(1 / 60); n++; }
    // 只留画布：凡是不含 canvas 的元素全部藏起来
    const cv = document.querySelector('canvas');
    document.querySelectorAll('body *').forEach(e => {
      if (e === cv || e.contains(cv)) return;
      e.style.visibility = 'hidden';
    });
    v.toggleLabels && v.toggleLabels(false);
  });
  await new Promise(r => setTimeout(r, 500));

  const C = [0.4050, 2.07, 0.3180];
  /* 注意：OrbitControls 的 minDistance 是 1，直接摆近景会被推回 1 米 —— 先放开限位 */
  const shots = [
    ['n_top.png', [0.4050, 2.430, 0.3183], [0.4050, 2.000, 0.3180], [0, 0, -1]],
    ['n_top_wide.png', [0.4160, 2.950, 0.1600], [0.4160, 2.000, 0.1600], [0, 0, -1]],
    ['n_iso.png', [0.4050 + 0.20, 2.30, 0.3180 + 0.24], C, [0, 1, 0]],
    ['n_corner.png', [0.4050 + 0.105, 2.115, 0.3180 + 0.125], [0.4380, 2.048, 0.3420], [0, 1, 0]],
    ['n_seam.png', [0.4050 + 0.045, 2.042, 0.3180 + 0.235], [0.4050, 2.036, 0.3180], [0, 1, 0]],
  ];
  await pg.evaluate(() => {
    const v = window.__twin;
    v.controls.minDistance = 0.03;
    v.controls.maxDistance = 60;
  });
  for (const [name, p, t, up] of shots) {
    await pg.evaluate((p, t, up) => {
      const v = window.__twin, T = window.__THREE;
      v.camera.position.set(p[0], p[1], p[2]);
      v.camera.up.set(up[0], up[1], up[2]);
      v.controls.target.set(t[0], t[1], t[2]);
      v.camera.lookAt(new T.Vector3(t[0], t[1], t[2]));
      v.controls.update();
      v.camera.updateMatrixWorld(true);
    }, p, t, up);
    await new Promise(r => setTimeout(r, 450));
    await pg.screenshot({ path: path.join(OUT, name) });
    console.log('saved', name);
  }
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
