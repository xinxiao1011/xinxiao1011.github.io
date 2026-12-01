// 诊断：为什么 probe_pla80 出图全黑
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
  await new Promise(r => server.listen(9316, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 900000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1000, height: 1000 });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('http://127.0.0.1:9316/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1500);
  const d = await pg.evaluate(() => {
    const v = window.__twin;
    const cv = document.querySelector('canvas');
    const r = cv ? cv.getBoundingClientRect() : null;
    let meshes = 0, vis = 0;
    v.scene.traverse(o => { if (o.isMesh) { meshes++; if (o.visible) vis++; } });
    const keep = v.scene.getObjectByName('下料机械手');
    return {
      canvas: r ? [Math.round(r.width), Math.round(r.height), Math.round(r.left), Math.round(r.top)] : null,
      meshes, vis,
      keepFound: !!keep, keepType: keep && keep.type, keepName: keep && keep.name,
      keepChildren: keep ? keep.children.length : -1,
      cam: [v.camera.position.x, v.camera.position.y, v.camera.position.z].map(n => +n.toFixed(3)),
      near: v.camera.near, far: v.camera.far,
      stageRect: (() => { const s = document.getElementById('stage'); const q = s.getBoundingClientRect(); return [Math.round(q.width), Math.round(q.height)]; })(),
    };
  });
  console.log(JSON.stringify(d, null, 1));
  console.log('pageerror: ' + (errs.length ? errs.join(' | ') : '无'));
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
