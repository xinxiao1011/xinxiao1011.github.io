const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => { let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html'; fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); }); });
(async () => {
  await new Promise(r => server.listen(9177, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 800, height: 600 });
  await pg.goto('http://127.0.0.1:9177/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  const out = await pg.evaluate(() => {
    const v = window.__twin;
    const tgt = v.root.getObjectByName('工作台_工装105');
    // 统计当前可见 mesh 数
    let vis = 0, batch = 0;
    v.root.traverse(o => { if (o.isMesh) { if (o.visible) vis++; if (o.name.startsWith('BATCH')) batch++; } });
    const tgtVis = tgt ? tgt.visible : 'NOT FOUND';
    const tgtInScene = tgt ? (!!tgt.getWorldPosition(new (window.__THREE.Vector3)())) : false;
    return { vis, batch, tgtVis, tgtName: tgt ? tgt.name : null, meshCount: v.meshes.length };
  });
  console.log(JSON.stringify(out));
  await b.close(); server.close();
})();
