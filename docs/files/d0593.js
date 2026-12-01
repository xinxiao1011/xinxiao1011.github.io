// 诊断：抓全部 console / pageerror / requestfailed，看加载卡在哪
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs'), os = require('os');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const PORT = 9442;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.stl': 'model/stl', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { console.log('404', p); s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d);
  });
});
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  let b = null;
  try {
    await new Promise((res, rej) => { server.on('error', rej); server.listen(PORT, res); });
    b = await puppeteer.launch({
      executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
      headless: 'new', protocolTimeout: 600000,
      userDataDir: path.join(os.tmpdir(), 'wb_err_' + Date.now()),
      args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox', '--disable-extensions']
    });
    const pg = await b.newPage();
    await pg.setViewport({ width: 1080, height: 800 });
    pg.on('console', m => console.log('[console.' + m.type() + ']', m.text()));
    pg.on('pageerror', e => console.log('[pageerror]', e.message, '\n', e.stack));
    pg.on('requestfailed', r => console.log('[reqfail]', r.url(), r.failure() && r.failure().errorText));
    pg.on('response', r => { if (r.status() >= 400) console.log('[http' + r.status() + ']', r.url()); });
    await pg.goto('http://127.0.0.1:' + PORT + '/index.html?v=' + Date.now(), { waitUntil: 'load' });
    for (let i = 0; i < 12; i++) {
      await wait(1000);
      const st = await pg.evaluate(() => ({
        hasTwin: !!window.__twin,
        ready: window.__twin ? window.__twin.ready : null,
        parts: window.__twin && window.__twin.meshes ? window.__twin.meshes.length : -1,
        hasValve: !!(window.__twin && window.__twin.sprayValve),
        overlay: document.querySelector('.loading, .loader, #loading') ? (document.querySelector('.loading, .loader, #loading').style.display || 'visible') : 'none',
      })).catch(e => ({ evalErr: e.message }));
      console.log(i + 's', JSON.stringify(st));
      if (st.ready) break;
    }
  } catch (e) {
    console.error('FAIL:', e && e.stack || e);
  } finally {
    try { if (b) await b.close(); } catch (e) { }
    try { server.close(); } catch (e) { }
  }
})();
