const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => { let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html'; fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); }); });
const NAME = process.argv[2] || '工作台_工装49';
(async () => {
  await new Promise(r => server.listen(9172, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 700, height: 500 });
  await pg.goto('http://127.0.0.1:9172/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  const out = await pg.evaluate((NAME) => {
    const v = window.__twin;
    const tgt = v.root.getObjectByName(NAME);
    v.root.traverse(o => { if (o.isMesh) o.visible = false; });
    tgt.visible = true;
    let p = tgt.parent; while (p) { p.visible = true; p = p.parent; }
    if (v.grid) v.grid.visible = false;
    // 等待一帧后再统计 visible mesh
    const vis = [];
    v.root.traverse(o => { if (o.isMesh && o.visible) vis.push(o.name + ' | parent=' + (o.parent ? o.parent.name : 'none')); });
    // tgt 的父链
    const chain = []; let q = tgt; while (q) { chain.push(q.name + (q.isMesh?'(mesh)':'(group)')); q = q.parent; }
    return { vis, chain };
  }, NAME);
  await new Promise(r => setTimeout(r, 300));
  const out2 = await pg.evaluate(() => {
    const v = window.__twin; const vis = [];
    v.root.traverse(o => { if (o.isMesh && o.visible) vis.push(o.name); });
    return vis;
  });
  console.log('immediate vis:', JSON.stringify(out.vis));
  console.log('after 300ms vis:', JSON.stringify(out2));
  console.log('parent chain:', JSON.stringify(out.chain));
  await b.close(); server.close();
})();
