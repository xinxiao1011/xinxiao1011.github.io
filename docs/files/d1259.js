// 水平射线查座环在 4 个方位是否有壁：node probe_wall.js CX CZ [Y]
const puppeteer = require('puppeteer-core'), http = require('http'), fs = require('fs'), path = require('path');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d);
  });
});
const CX = Number(process.argv[2] || -0.684), CZ = Number(process.argv[3] || 0.867), Y = Number(process.argv[4] || 2.16);
(async () => {
  await new Promise(r => server.listen(9284, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 700, height: 500 });
  await pg.goto('http://127.0.0.1:9284/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 600));
  const out = await pg.evaluate(async (CX, CZ, Y) => {
    const THREE = await import('/lib/three.module.min.js');
    const v = window.__twin;
    if (v.dispenseValve) v.dispenseValve.group.visible = false;
    const rc = new THREE.Raycaster();
    const pick = h => !/^回旋式点胶阀/.test(h.object.name);
    const res = {};
    for (const [k, dx, dz] of [['+x', 1, 0], ['-x', -1, 0], ['+z', 0, 1], ['-z', 0, -1]]) {
      const o = new THREE.Vector3(CX + dx * 0.30, Y, CZ + dz * 0.30);
      rc.set(o, new THREE.Vector3(-dx, 0, -dz).normalize());
      const hits = rc.intersectObjects(v.meshes, false).filter(pick).slice(0, 4);
      res[k] = hits.map(h => `${(0.30 - h.distance).toFixed(3)}m→${h.point.y.toFixed(3)} ${h.object.name}`);
    }
    return res;
  }, CX, CZ, Y);
  for (const k of ['+x', '-x', '+z', '-z']) console.log(k, JSON.stringify(out[k]));
  await b.close(); server.close();
})();
