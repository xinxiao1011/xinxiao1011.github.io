// 诊断：为什么「夹爪」标签没建出来
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
(async () => {
  await new Promise(r => server.listen(9139, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 900 });
  pg.on('console', m => { const t = m.text(); if (/\[Twin\]|Unload|标注/.test(t)) console.log('LOG:', t); });
  pg.on('pageerror', e => console.log('ERR:', e.message));
  await pg.goto('http://127.0.0.1:9139/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  const info = await pg.evaluate(() => {
    const v = window.__twin;
    const N = '下料机械手 · 白色夹爪';
    const a = v.root.getObjectByName(N), bb = v.scene.getObjectByName(N);
    return {
      inRoot: !!a, inScene: !!bb,
      byName: v.scene.getObjectByName(N) ? v.scene.getObjectByName(N).name : null,
      labels: v.labels.map(L => L.spec.text),
      unloadChildren: v.unloadArm.group.children.map(c => c.name),
    };
  });
  console.log(JSON.stringify(info, null, 1));
  await b.close(); server.close();
})();
