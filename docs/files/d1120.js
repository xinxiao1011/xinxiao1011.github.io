const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream' }); s.end(d); });
});
(async () => {
  await new Promise(r => server.listen(8967, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 800 });
  await pg.goto('http://127.0.0.1:8967/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  const out = await pg.evaluate(() => {
    const v = window.__twin, THREE = v.THREE || null;
    const res = { dur: v.animDuration, nMesh: v.meshes.length, names: [] };
    v.animActions.forEach(a => { a.paused = false; a.play(); });
    v.mixer.setTime(2.125);
    v.animActions.forEach(a => { a.paused = true; });
    v.scene.updateMatrixWorld(true);
    const want = ['补_夹爪_蓝色本体','补_夹爪_指1','补_夹爪_指-1','补_夹爪_爪头1','补_夹爪_爪头-1','工件_绿块','补_三色灯_立柱'];
    for (const nm of want) {
      const o = v.scene.getObjectByName(nm);
      if (!o) { res.names.push([nm, 'MISSING']); continue; }
      const p = o.getWorldPosition(new (o.position.constructor)());
      res.names.push([nm, [+p.x.toFixed(3), +p.y.toFixed(3), +p.z.toFixed(3)], o.visible]);
    }
    return res;
  });
  console.log(JSON.stringify(out, null, 1));
  await b.close(); server.close();
})();
