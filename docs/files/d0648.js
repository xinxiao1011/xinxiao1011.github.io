const puppeteer = require('puppeteer-core'), http = require('http'), path = require('path'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  await new Promise(r => server.listen(9338, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 300000, args: ['--enable-gpu', '--use-angle=d3d11', '--no-sandbox'] });
  const pg = await b.newPage();
  await pg.goto('http://127.0.0.1:9338/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1200);
  const rows = await pg.evaluate(() => {
    const v = window.__twin, TH = window.__THREE, out = [];
    v.scene.traverse(o => {
      if (!o.isMesh) return;
      const n = o.name || '';
      if (!/工装99|工装11|工装145|工装16\b/.test(n)) return;
      const bb = new TH.Box3().setFromObject(o); if (bb.isEmpty()) return;
      const s = bb.getSize(new TH.Vector3()), c = bb.getCenter(new TH.Vector3());
      out.push(n + '  vis=' + (o.visible ? 1 : 0) + '  size ' + [s.x, s.y, s.z].map(x => (x * 1000).toFixed(0)).join('×') + '  ctr ' + [c.x, c.y, c.z].map(x => (x * 1000).toFixed(0)).join(','));
    });
    return out;
  });
  console.log(rows.join('\n') || '(无匹配)');
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
