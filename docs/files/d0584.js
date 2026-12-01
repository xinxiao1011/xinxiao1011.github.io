const puppeteer = require('puppeteer-core');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = process.cwd(); const PORT = 9717;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm', '.json': 'application/json', '.png': 'image/png' };
const srv = http.createServer((q, r) => { let u = decodeURIComponent(q.url.split('?')[0]); if (u === '/') u = '/index.html';
  fs.readFile(path.join(ROOT, u), (e, d) => { if (e) { r.writeHead(404); return r.end('nf'); } r.writeHead(200, { 'Content-Type': MIME[path.extname(u)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); r.end(d); }); });
(async () => {
  await new Promise(r => srv.listen(PORT, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox', '--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
  const pg = await b.newPage();
  await pg.setViewport({ width: 900, height: 700 });
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 1800));
  const out = await pg.evaluate(() => {
    const v = window.__twin;
    const o = v.root.getObjectByName('IRB_J4_WRIST');
    const kids = [];
    o.traverse(x => kids.push({ n: x.name, t: x.type, isMesh: !!x.isMesh, cnt: x.geometry && x.geometry.attributes && x.geometry.attributes.position ? x.geometry.attributes.position.count : null, keys: x.geometry ? Object.keys(x.geometry.attributes) : null, visible: x.visible }));
    /* 全场景里所有名字以 IRB 开头的 */
    const irbs = [];
    v.root.traverse(x => { if (x.name && /^IRB/.test(x.name)) irbs.push({ n: x.name, t: x.type, isMesh: !!x.isMesh, cnt: x.isMesh && x.geometry ? x.geometry.attributes.position.count : null }); });
    return { self: { n: o.name, t: o.type, isMesh: !!o.isMesh }, kids, irbs };
  });
  console.log(JSON.stringify(out, null, 1).slice(0, 3000));
  await b.close(); srv.close();
})();
