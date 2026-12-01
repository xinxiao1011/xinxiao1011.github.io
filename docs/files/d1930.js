// 单件 STL 多视角出图：node tools/qa/_stlone_shot.js [{"name":"front","dir":[0,0,1]}]
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.stl': 'model/stl', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    s.end(d);
  });
});
(async () => {
  await new Promise(r => server.listen(9295, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1100, height: 900 });
  const logs = [];
  pg.on('console', m => logs.push(m.type() + ': ' + m.text()));
  pg.on('pageerror', e => logs.push('[pageerror] ' + e.message));
  const SRC = process.argv[3] || '';
  await pg.goto('http://127.0.0.1:9295/tools/qa/_stlone.html?v=' + Date.now() + (SRC ? '&src=' + encodeURIComponent(SRC) : ''), { waitUntil: 'load' });
  try { await pg.waitForFunction(() => window.__done, { timeout: 60000 }); }
  catch (e) { console.log('WAIT FAIL'); console.log(logs.join('\n')); await b.close(); server.close(); process.exit(1); }
  console.log(JSON.stringify(await pg.evaluate(() => window.__info)));
  const views = JSON.parse(process.argv[2] || '[{"name":"front","dir":[0,0,1]}]');
  for (const v of views) {
    await pg.evaluate((v) => {
      if (v.zoom) return window.__zoom(v.zoom[0], v.zoom[1], v.zoom[2], v.zoom[3], v.dir);
      return window.__look(v.dir, v.pad || 1.18);
    }, v);
    await pg.screenshot({ path: path.join(ROOT, '_checks', v.name + '.png') });
    console.log('shot', v.name);
  }
  const bad = logs.filter(l => l.includes('pageerror') || l.startsWith('error'));
  if (bad.length) console.log(bad.join('\n'));
  await b.close(); server.close();
})();
