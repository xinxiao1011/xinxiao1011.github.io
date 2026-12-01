const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
(async () => {
  await new Promise(r => server.listen(9153, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 900 });
  pg.on('console', m => { const t = m.text(); if (/error|Error|失败/.test(t) || m.type() === 'error') console.log('[console]', m.type(), t); });
  pg.on('pageerror', e => console.log('[pageerror]', e.message));
  await pg.goto('http://127.0.0.1:9153/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await new Promise(r => setTimeout(r, 12000));
  const st = await pg.evaluate(() => ({
    ready: !!(window.__twin && window.__twin.ready),
    err: window.__lastErr ? (window.__lastErr.message + '\n' + window.__lastErr.stack) : null,
  }));
  console.log(JSON.stringify({ ready: st.ready }));
  console.log(st.err || '(no __lastErr)');
  await b.close(); server.close();
})();
