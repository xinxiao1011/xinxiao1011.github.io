/**
 * 第 136 轮：盒子底缘接缝近景（低角度平视），判断是否悬空 / 陷坑 / 压在台阶上。
 */
const puppeteer = require('puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = process.cwd();
const PORT = 9557;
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
  await pg.setViewport({ width: 1400, height: 900, deviceScaleFactor: 1 });
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 3000));

  await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, fa = v.flowAction;
    fa.trigger();
    let n = 0;
    while (n < 6000 && !(fa.stage === 0 && fa.seg >= 14)) { fa.update(1 / 60); n++; }
    document.querySelectorAll('header, footer, .hud, .panel, .toolbar, .rail, #hud, #side, #tip, .hover-tip')
      .forEach(e => { e.style.visibility = 'hidden'; });
    v.toggleLabels && v.toggleLabels(false);
  });
  await new Promise(r => setTimeout(r, 500));

  const C = [0.4165, 2.045, 0.1233];
  const shots = [
    ['seam_front.png', [C[0] + 0.02, 2.075, C[2] + 0.36], C],
    ['seam_left.png', [C[0] - 0.36, 2.075, C[2] + 0.02], C],
    ['seam_iso.png', [C[0] + 0.22, 2.18, C[2] + 0.26], C],
  ];
  for (const [name, p, t] of shots) {
    await pg.evaluate((p, t) => {
      const v = window.__twin, T = window.__THREE;
      v.camera.position.set(p[0], p[1], p[2]);
      v.camera.up.set(0, 1, 0);
      v.controls.target.set(t[0], t[1], t[2]);
      v.camera.lookAt(new T.Vector3(t[0], t[1], t[2]));
      v.controls.update();
      v.camera.updateMatrixWorld(true);
    }, p, t);
    await new Promise(r => setTimeout(r, 450));
    await pg.screenshot({ path: path.join(OUT, name) });
    console.log('saved', name);
  }
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
