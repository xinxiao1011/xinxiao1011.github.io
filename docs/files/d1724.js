/**
 * 第 136 轮：固定台俯视 / 斜视出图 —— 看盒子现在落在板上的什么位置、与截图差多少。
 */
const puppeteer = require('puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = process.cwd();
const PORT = 9548;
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

  // 隐藏 UI，并把盒子摆到当前 FIX_POS（流程一第 14 段落位）
  await pg.evaluate(() => {
    document.querySelectorAll('header, footer, .hud, .panel, .toolbar, .rail, #hud, #side, #tip, .hover-tip')
      .forEach(e => { e.style.visibility = 'hidden'; });
    const v = window.__twin, fa = v.flowAction;
    v.toggleLabels && v.toggleLabels(false);
    const T = window.__THREE;
    // 盒子摆到落位（与 #onBoundary i=14 完全同一来源）
    fa.box.position.set(0.4165, 2.0100 + 0.0585, 0.1233);
    fa.box.visible = true;
    // 臂让开：摆到待机位，避免遮挡俯视
    fa.setPose(fa.idlePose);
  });
  await new Promise(r => setTimeout(r, 600));

  const shot = async (name, pos, tgt, up) => {
    await pg.evaluate((p, t, u) => {
      const v = window.__twin, T = window.__THREE;
      v.camera.position.set(p[0], p[1], p[2]);
      v.camera.up.set(u[0], u[1], u[2]);
      v.controls.target.set(t[0], t[1], t[2]);
      v.camera.lookAt(new T.Vector3(t[0], t[1], t[2]));
      v.controls.update();
      v.camera.updateMatrixWorld(true);
    }, pos, tgt, up);
    await new Promise(r => setTimeout(r, 500));
    await pg.screenshot({ path: path.join(OUT, name) });
    console.log('saved', name);
  };

  const C = [0.4159, 2.010, 0.1220];
  await shot('top.png', [C[0], C[1] + 1.30, C[2] + 0.0008], C, [0, 0, -1]);
  await shot('persp.png', [C[0] + 0.10, C[1] + 0.72, C[2] + 0.62], C, [0, 1, 0]);
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
