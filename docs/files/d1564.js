// 校验「井升推料台」标签锚点落点：按标签圆点屏幕坐标裁剪局部图
// node pushdot.js
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
(async () => {
  await new Promise(r => server.listen(9152, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1400, height: 1000 });
  await pg.goto('http://127.0.0.1:9152/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await pg.evaluate(() => { window.__twin.setAutoRotate(false); });
  await new Promise(r => setTimeout(r, 1500));

  const info = await pg.evaluate(() => {
    const t = window.__twin;
    const out = [];
    for (const L of t.labels) {
      if (!L.spec.text.includes('井升')) continue;
      const r = L.dot.getBoundingClientRect();
      const e = L.el.getBoundingClientRect();
      out.push({ text: L.spec.text, node: L.spec.node,
        dot: [Math.round(r.left + r.width / 2), Math.round(r.top + r.height / 2)],
        bubble: [Math.round(e.left), Math.round(e.top), Math.round(e.width), Math.round(e.height)] });
    }
    const c = t.renderer.domElement.getBoundingClientRect();
    return { labels: out, canvas: [Math.round(c.left), Math.round(c.top), Math.round(c.width), Math.round(c.height)] };
  });
  console.log(JSON.stringify(info, null, 1));

  const [cx0, cy0, cw, ch] = info.canvas;
  await pg.screenshot({ path: '_checks/push_def_full.png', clip: { x: cx0, y: cy0, width: cw, height: ch } });
  const L = info.labels[0];
  if (L) {
    const w = 560, h = 500;
    const x = Math.min(Math.max(cx0, L.dot[0] - w / 2), cx0 + cw - w);
    const y = Math.min(Math.max(cy0, L.dot[1] - h / 2), cy0 + ch - h);
    await pg.screenshot({ path: '_checks/push_def_dot.png', clip: { x, y, width: w, height: h } });
  }
  await b.close(); server.close();
})();
