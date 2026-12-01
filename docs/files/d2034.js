// 第 85 轮收尾核验：部件数、工装99 是否从部件树消失、标签数、页面报错
const puppeteer = require('puppeteer-core'), http = require('http'), path = require('path'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  await new Promise(r => server.listen(9356, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 900000, args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1000, height: 780 });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  const warns = []; pg.on('console', m => { const t = m.text(); if (/标注|缺失|不存在/.test(t)) warns.push(t); });
  await pg.goto('http://127.0.0.1:9356/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(2500);
  const r = await pg.evaluate(() => {
    const v = window.__twin;
    const has99 = v.meshes.filter(m => /工装99/.test(m.name || '')).map(m => m.name);
    const inScene = !!v.scene.getObjectByName('工作台_工装99');
    return {
      parts: v.stats.parts, labels: (v.labels || []).length,
      dropped: (v.droppedParts || []).length, has99, inScene,
      partTree: document.querySelectorAll('#tree [data-part], .tree-item').length,
    };
  });
  console.log(JSON.stringify(r, null, 1));
  console.log('告警:', warns.length ? warns.join(' | ') : '无');
  console.log('pageerror:', errs.length ? errs.join('\n') : '无');
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
