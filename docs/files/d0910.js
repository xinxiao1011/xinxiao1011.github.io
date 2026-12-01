// 只留「夹爪」一条标签，确认引导线指到哪
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
(async () => {
  await new Promise(r => server.listen(9141, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1500, height: 940 });
  await pg.goto('http://127.0.0.1:9141/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 800));
  const pos = await pg.evaluate(() => {
    const v = window.__twin;
    for (const L of v.labels) if (L.spec.text !== '夹爪') { L.el.remove(); L.stem.remove(); L.dot.remove(); }
    v.labels = v.labels.filter(L => L.spec.text === '夹爪');
    const L = v.labels[0];
    const stage = v.stage.getBoundingClientRect();
    const r = L.el.getBoundingClientRect(), d = L.dot.getBoundingClientRect();
    return { stage: [stage.left, stage.top], box: [r.left - stage.left, r.top - stage.top, r.width, r.height], dot: [d.left - stage.left + d.width / 2, d.top - stage.top + d.height / 2], mesh: L.mesh.name };
  });
  console.log(JSON.stringify(pos));
  await new Promise(r => setTimeout(r, 700));
  await pg.screenshot({ path: path.join(ROOT, '_only_grip.png') });
  await b.close(); server.close();
})();
