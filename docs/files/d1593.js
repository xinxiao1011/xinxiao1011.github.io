/* 出图：待机姿态「改前（工作零位）/ 改后（左转 90°）」同机位对比，裁剪到机械臂
 * 用法：node tools/qa/render_idle_compare.js
 */
const puppeteer = require('puppeteer-core');
const http = require('http'), fs = require('fs'), path = require('path');

const ROOT = path.resolve(__dirname, '../..');
const OUT = path.join(__dirname, '_docs');
const PORT = 9486;
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm',
  '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg',
};
const server = http.createServer((q, r) => {
  let p = decodeURIComponent(q.url.split('?')[0]);
  if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { r.writeHead(404); return r.end('nf'); }
    r.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    r.end(d);
  });
});

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  await new Promise(r => server.listen(PORT, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new',
    args: ['--no-sandbox', '--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'],
  });
  const pg = await b.newPage();
  await pg.setViewport({ width: 1500, height: 1000, deviceScaleFactor: 1.2 });
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 900));

  // 机位：对准机械臂，保持默认视角方向（方位 51°、俯角约 26°）
  await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE;
    const box = new T.Box3();
    v.flowAction.rigs.J2.traverse(o => { if (o.isMesh) box.expandByObject(o); });
    const c = box.getCenter(new T.Vector3());
    const size = box.getSize(new T.Vector3()).length();
    const dir = new T.Vector3(0.63, 0.42, 0.66).normalize();
    v.controls.target.copy(c);
    v.camera.position.copy(c).addScaledVector(dir, size * 1.05);
    v.controls.update();
  });
  await new Promise(r => setTimeout(r, 500));

  const clip = await pg.evaluate(() => {
    const r = document.querySelector('canvas').getBoundingClientRect();
    return { x: Math.round(r.x), y: Math.round(r.y), width: Math.round(r.width), height: Math.round(r.height) };
  });

  const shot = async (tag, pose) => {
    await pg.evaluate((p) => {
      const fa = window.__twin.flowAction;
      fa.setPose(p);
      window.__twin.root.updateMatrixWorld(true);
    }, pose);
    await new Promise(r => setTimeout(r, 400));
    const f = path.join(OUT, `idle_cmp_${tag}.png`);
    // 只截机械臂附近
    await pg.screenshot({
      path: f,
      clip: { x: clip.x + Math.round(clip.width * 0.18), y: clip.y + Math.round(clip.height * 0.05), width: Math.round(clip.width * 0.64), height: Math.round(clip.height * 0.72) },
    });
    console.log(tag, '->', f);
  };

  await shot('rest', { j1: 0.2098, j2: 0, j3: 0, j5: Math.PI / 2 });
  await shot('idle', { j1: 0.2098 + Math.PI / 2, j2: 0, j3: 0, j5: Math.PI / 2 });

  await b.close();
  server.close();
})();
