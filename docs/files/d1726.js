/**
 * 第 136 轮：严格俯视（相机在板心正上方 0.85 m，up = -z），出带盒子/不带盒子两张图。
 */
const puppeteer = require('puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = process.cwd();
const PORT = 9552;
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
  await pg.setViewport({ width: 1400, height: 1100, deviceScaleFactor: 1 });
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 3000));

  const px = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, fa = v.flowAction;
    v.toggleLabels && v.toggleLabels(false);
    document.querySelectorAll('header, footer, .hud, .panel, .toolbar, .rail, #hud, #side, #tip, .hover-tip')
      .forEach(e => { e.style.visibility = 'hidden'; });
    fa.box.position.set(0.4165, 2.0100 + 0.0585, 0.1233);
    fa.box.visible = true;
    fa.setPose(fa.idlePose);

    const C = new T.Vector3(0.4159, 2.010, 0.1220);
    v.camera.position.set(C.x, C.y + 0.86, C.z);
    v.camera.up.set(0, 0, -1);
    v.controls.target.copy(C);
    v.camera.lookAt(C);
    v.controls.update();
    v.camera.updateMatrixWorld(true);

    // 投影几个基准点，供裁剪/标注使用
    const el = v.renderer.domElement, rect = el.getBoundingClientRect();
    const pr = p => {
      const q = p.clone().project(v.camera);
      return [Math.round(rect.left + (q.x * .5 + .5) * rect.width), Math.round(rect.top + (-q.y * .5 + .5) * rect.height)];
    };
    return {
      rect: [rect.left, rect.top, rect.width, rect.height],
      c: pr(C),
      x0: pr(new T.Vector3(0.2344, 2.01, 0.1220)),
      x1: pr(new T.Vector3(0.5974, 2.01, 0.1220)),
      z0: pr(new T.Vector3(0.4159, 2.01, -0.2263)),
      z1: pr(new T.Vector3(0.4159, 2.01, 0.4704)),
      boxC: pr(new T.Vector3(0.4165, 2.1365, 0.1233)),
    };
  });
  console.log(JSON.stringify(px));
  await new Promise(r => setTimeout(r, 700));
  await pg.screenshot({ path: path.join(OUT, 'plan_box.png') });
  await pg.evaluate(() => { window.__twin.flowAction.box.visible = false; });
  await new Promise(r => setTimeout(r, 600));
  await pg.screenshot({ path: path.join(OUT, 'plan_plate.png') });
  console.log('saved plan_box.png / plan_plate.png');
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
