/* 出图：待机零位 / 左转 90° / 右转 90°，用默认机位各拍一张，供肉眼判断「正对屏幕」
 * 用法：node tools/qa/render_turn_options.js
 */
const puppeteer = require('puppeteer-core');
const http = require('http'), fs = require('fs'), path = require('path');

const ROOT = path.resolve(__dirname, '../..');
const OUT = path.join(__dirname, '_docs');
const PORT = 9478;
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
  await pg.setViewport({ width: 1280, height: 900, deviceScaleFactor: 1 });
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 1000));

  const cases = [
    ['rest', 0.2098],
    ['left90', 0.2098 + Math.PI / 2],
    ['right90', 0.2098 - Math.PI / 2],
  ];
  for (const [tag, j1] of cases) {
    await pg.evaluate((j1) => {
      window.__twin.flowAction.setPose({ j1, j2: 0, j3: 0, j5: Math.PI / 2 });
    }, j1);
    await new Promise(r => setTimeout(r, 500));
    const f = path.join(OUT, `turn_${tag}.png`);
    await pg.screenshot({ path: f });
    console.log(tag, '->', f);
  }

  await b.close();
  server.close();
})();
