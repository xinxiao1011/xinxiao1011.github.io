const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream' }); s.end(d);
  });
});
(async () => {
  await new Promise(r => server.listen(8963, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 800 });
  await pg.goto('http://127.0.0.1:8963/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  const info = await pg.evaluate(() => {
    const v = window.__twin;
    return { keys: Object.keys(v), scale: v.normalizeScale, pos: v.root ? [v.root.position.x, v.root.position.y, v.root.position.z] : null,
             cam: [v.camera.position.x, v.camera.position.y, v.camera.position.z], tgt: [v.controls.target.x, v.controls.target.y, v.controls.target.z],
             fov: v.camera.fov, auto: v.autoRotate };
  });
  console.log(JSON.stringify(info));
  const after = await pg.evaluate(() => {
    const v = window.__twin;
    v.camera.position.set(0.8, 1.16, 1.72);
    v.controls.target.set(1.01, 0.93, 1.28);
    v.controls.update();
    return [v.camera.position.x, v.camera.position.y, v.camera.position.z, v.controls.target.x, v.controls.target.y, v.controls.target.z];
  });
  console.log('set ->', JSON.stringify(after));
  await new Promise(r => setTimeout(r, 900));
  const later = await pg.evaluate(() => {
    const v = window.__twin;
    return [v.camera.position.x, v.camera.position.y, v.camera.position.z, v.controls.target.x, v.controls.target.y, v.controls.target.z];
  });
  console.log('later ->', JSON.stringify(later));
  await b.close(); server.close();
})();
