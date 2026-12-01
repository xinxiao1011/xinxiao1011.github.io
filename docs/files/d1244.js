const puppeteer = require('puppeteer-core'), http = require('http'), path = require('path'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
(async () => {
  await new Promise(r => server.listen(9278, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 900000, args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 800, height: 600 });
  await pg.goto('http://127.0.0.1:9278/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 800));
  const L = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, out = [];
    const rc = new T.Raycaster(); v.scene.updateMatrixWorld(true);
    const targets = []; v.scene.traverse(o => { if (o.isMesh && o.visible !== false) targets.push(o); });
    const up = new T.Vector3(0, 1, 0);
    const pts = [
      ['盖子台·散热器', 0.533, -0.122], ['空盒', 0.4165, 0.1233], ['加热台', -0.528, 0.4125],
      ['台面01', -0.528, 0.615], ['中途 1', 0.30, 0.10], ['中途 2', 0.10, 0.20], ['中途 3', -0.10, 0.30],
    ];
    for (const [nm, x, z] of pts) {
      rc.set(new T.Vector3(x, 2.30, z), up); rc.far = 1.2;
      const h = rc.intersectObjects(targets, false).filter(q => q.distance > 0.001)[0];
      out.push(`${nm.padEnd(10)} (${x}, ${z}) 从 2.30 上打 → ${h ? (2.30 + h.distance).toFixed(3) + '  ' + (h.object.name || 'mesh') : '无遮挡到 3.5'}`);
    }
    return out;
  });
  console.log(L.join('\n'));
  await b.close(); server.close();
})();
