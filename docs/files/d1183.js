// 屏幕取点认件：给定相机与画面归一化坐标，射线求交打印零件名 + 世界坐标
// node probe_pixels.js PX PY PZ TX TY TZ 0.34,0.49 0.55,0.42 ...
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d);
  });
});
const [PX, PY, PZ, TX, TY, TZ] = process.argv.slice(2, 8).map(Number);
const PTS = process.argv.slice(8).map(s => s.split(',').map(Number));
(async () => {
  await new Promise(r => server.listen(9217, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 900 });
  await pg.goto('http://127.0.0.1:9217/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 600));
  const out = await pg.evaluate(async (PX, PY, PZ, TX, TY, TZ, PTS) => {
    const THREE = await import('/lib/three.module.min.js');
    const v = window.__twin;
    v.setAutoRotate(false);
    v.camera.position.set(PX, PY, PZ);
    v.controls.target.set(TX, TY, TZ);
    v.camera.updateProjectionMatrix(); v.controls.update();
    v.camera.updateMatrixWorld(true); v.scene.updateMatrixWorld(true);
    const rc = new THREE.Raycaster();
    const res = [];
    for (const [nx, ny] of PTS) {
      rc.setFromCamera(new THREE.Vector2(nx * 2 - 1, -(ny * 2 - 1)), v.camera);
      const hits = rc.intersectObjects(v.meshes, false);
      res.push({ nx, ny, n: hits.length ? hits[0].object.name : null, p: hits.length ? hits[0].point.toArray().map(x => +x.toFixed(3)) : null });
    }
    return res;
  }, PX, PY, PZ, TX, TY, TZ, PTS);
  for (const r of out) console.log(`(${r.nx.toFixed(2)},${r.ny.toFixed(2)}) ->`, (r.n || '空').padEnd(20), r.p ? JSON.stringify(r.p) : '');
  await b.close(); server.close();
})();
