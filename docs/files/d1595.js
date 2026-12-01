/* 出图：把 UI 收掉，只留 3D，比较待机零位与几个旋转角度，判断哪个「正对屏幕」
 * 用法：node tools/qa/render_turn_angles.js
 */
const puppeteer = require('puppeteer-core');
const http = require('http'), fs = require('fs'), path = require('path');

const ROOT = path.resolve(__dirname, '../..');
const OUT = path.join(__dirname, '_docs');
const PORT = 9479;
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
  await pg.setViewport({ width: 1100, height: 900, deviceScaleFactor: 1 });
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 1000));

  const cases = [
    ['a_rest', 0],
    ['b_left90', +Math.PI / 2],
    ['c_right90', -Math.PI / 2],
    ['d_face_cam', -0.4690],
  ];
  for (const [tag, delta] of cases) {
    await pg.evaluate((delta) => {
      const fa = window.__twin.flowAction;
      fa.setPose({ j1: 0.2098 + delta, j2: 0, j3: 0, j5: Math.PI / 2 });
    }, delta);
    await new Promise(r => setTimeout(r, 450));
    const f = path.join(OUT, `turn2_${tag}.png`);
    const clip = await pg.evaluate(() => {
      const c = document.querySelector('canvas');
      const r = c.getBoundingClientRect();
      return { x: Math.round(r.x), y: Math.round(r.y), width: Math.round(r.width), height: Math.round(r.height) };
    });
    await pg.screenshot({ path: f, clip });
    console.log(tag, '->', f);
  }

  await b.close();
  server.close();
})();
