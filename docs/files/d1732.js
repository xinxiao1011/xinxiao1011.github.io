/**
 * 第 136 轮：极低机位从「前方（−z）」看盒子底缘 ——
 * 固定台台面在盒子前缘那一带有一个 90×66 的方孔（x 0.364~0.454 / z 0.210~0.276），
 * 盒心贴到 z 0.318 后，盒底前缘 0.263~0.276 这一段会压在方孔上方。
 * 这张图用来判断：从低角度看，会不会出现「盒子前缘悬空」的观感。
 */
const puppeteer = require('puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = process.cwd();
const PORT = 9585;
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

  const info = await pg.evaluate(() => {
    const v = window.__twin, fa = v.flowAction;
    fa.trigger();
    let n = 0;
    while (n < 9000 && !(fa.stage === 0 && fa.seg >= 18)) { fa.update(1 / 60); n++; }
    const cv = document.querySelector('canvas');
    document.querySelectorAll('body *').forEach(e => {
      if (e === cv || e.contains(cv)) return;
      e.style.visibility = 'hidden';
    });
    v.toggleLabels && v.toggleLabels(false);
    v.controls.minDistance = 0.03;
    v.controls.maxDistance = 60;
    return { frames: n, seg: fa.seg };
  });
  await new Promise(r => setTimeout(r, 400));

  const shots = [
    ['f_low_front.png', [0.4050, 2.0135, 0.0550], [0.4050, 2.0300, 0.3000], [0, 1, 0]],
    ['f_low_iso.png', [0.3450, 2.0300, 0.0850], [0.4050, 2.0350, 0.3050], [0, 1, 0]],
  ];
  for (const [name, p, t, up] of shots) {
    await pg.evaluate((p, t, up) => {
      const v = window.__twin, T = window.__THREE;
      v.camera.up.set(up[0], up[1], up[2]);
      v.camera.position.set(p[0], p[1], p[2]);
      v.controls.target.set(t[0], t[1], t[2]);
      v.camera.lookAt(new T.Vector3(t[0], t[1], t[2]));
      v.controls.update();
      v.camera.updateMatrixWorld(true);
    }, p, t, up);
    await new Promise(r => setTimeout(r, 420));
    await pg.screenshot({ path: path.join(OUT, name) });
    console.log('saved', name);
  }
  console.log(JSON.stringify(info));
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
