// 检查加载时是否有「标注目标缺失」告警，并列出当前标签
const puppeteer = require('puppeteer-core'), http = require('http'), path = require('path'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d);
  });
});
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  await new Promise(r => server.listen(9337, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 300000, args: ['--enable-gpu', '--use-angle=d3d11', '--no-sandbox'] });
  const pg = await b.newPage();
  const logs = [];
  pg.on('console', m => { const t = m.text(); if (/缺失|warn|WARN/.test(t)) logs.push(t); });
  pg.on('pageerror', e => logs.push('pageerror: ' + e.message));
  await pg.goto('http://127.0.0.1:9337/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1200);
  const tags = await pg.evaluate(() => (window.__twin.labels || []).map(L => (L.spec.text || '') + ' / ' + (L.spec.tag || '')));
  console.log('标签数 ' + tags.length);
  console.log(tags.join('\n'));
  console.log('--- 告警 ---');
  console.log(logs.join('\n') || '无');
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
