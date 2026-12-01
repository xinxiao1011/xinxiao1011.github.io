/** 第 138 轮：抽两帧看「吸取」动作的实际画面（改时长后位置不该有变化）。 */
const puppeteer = require('puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');
const ROOT = process.cwd();
const PORT = 9650;
const OUT = path.join(ROOT, 'tools/qa/_scratch/round138');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg' };
const srv = http.createServer((q, r) => {
  let u = decodeURIComponent(q.url.split('?')[0]);
  if (u === '/') u = '/index.html';
  fs.readFile(path.join(ROOT, u), (e, d) => {
    if (e) { r.writeHead(404); return r.end('nf'); }
    r.writeHead(200, { 'Content-Type': MIME[path.extname(u)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    r.end(d);
  });
});
(async () => {
  await new Promise(r => srv.listen(PORT, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox', '--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
  const pg = await b.newPage();
  await pg.setViewport({ width: 1280, height: 800, deviceScaleFactor: 1.5 });
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 3000));

  const shots = [
    ['g1_grip.png', 0, 1, 0.55, [-0.20, 0.30, 0.10], [-0.20, 2.15, 0.87]],   // 流程一·对准夹爪件
    ['g2_vac.png', 1, 2, 0.55, [-0.12, 0.28, 0.12], [-0.44, 2.13, 0.87]],    // 流程二·贴住吸盘盘顶
    ['g3_vlv.png', 2, 1, 0.55, [0.16, 0.34, 0.10], [-0.63, 2.30, 0.87]],     // 流程三·贴住安装盘
  ];
  for (const [file, st, sg, frac, off, look] of shots) {
    await pg.evaluate((st, sg, frac, off, look) => {
      const v = window.__twin, fa = v.flowAction, T = window.__THREE;
      fa.stop && fa.stop();
      fa.trigger();
      let n = 0;
      while (n < 40000) {
        fa.update(1 / 60); n++;
        if (fa.stage === st && fa.seg === sg && fa.state().local >= frac) break;
      }
      const cv = document.querySelector('canvas');
      document.querySelectorAll('body *').forEach(e => { if (e === cv || e.contains(cv)) return; e.style.visibility = 'hidden'; });
      v.toggleLabels && v.toggleLabels(false);
      v.controls.minDistance = 0.05; v.controls.maxDistance = 60;
      v.camera.up.set(0, 1, 0);
      v.camera.position.set(look[0] + off[0], look[1] + off[1], look[2] + off[2]);
      v.controls.target.set(look[0], look[1], look[2]);
      v.camera.lookAt(new T.Vector3(look[0], look[1], look[2]));
      v.controls.update(); v.camera.updateMatrixWorld(true);
    }, st, sg, frac, off, look);
    await new Promise(r => setTimeout(r, 350));
    await pg.screenshot({ path: path.join(OUT, file) });
    console.log('saved', file);
  }
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
