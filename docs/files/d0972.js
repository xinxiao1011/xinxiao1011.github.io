// 任意相机下按像素拾取零件名 + 命中点世界坐标
// node pickcam.js PX PY PZ TX TY TZ "x,y;x,y;..." [W H]
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
const [PX, PY, PZ, TX, TY, TZ] = process.argv.slice(2, 8).map(Number);
const PTS = (process.argv[8] || '').split(';').filter(Boolean).map(s => s.split(',').map(Number));
const W = parseInt(process.env.W || '1400'), H = parseInt(process.env.H || '1000');
(async () => {
  await new Promise(r => server.listen(9132, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: W, height: H });
  await pg.goto('http://127.0.0.1:9132/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 700));
  const rows = await pg.evaluate(async (PX, PY, PZ, TX, TY, TZ, PTS) => {
    const THREE = await import('/lib/three.module.min.js');
    const v = window.__twin; v.setAutoRotate(false);
    v.labelLayer.style.display = 'none';
    v.camera.position.set(PX, PY, PZ); v.controls.target.set(TX, TY, TZ);
    v.camera.updateProjectionMatrix(); v.controls.update();
    v.camera.updateMatrixWorld(true); v.scene.updateMatrixWorld(true);
    const r = v.renderer.domElement.getBoundingClientRect();
    const rc = new THREE.Raycaster(); const out = [];
    for (const [x, y] of PTS) {
      // x,y 为画布局部像素（与 cam.js 截图同坐标系）
      const ndc = new THREE.Vector2((x / r.width) * 2 - 1, -(y / r.height) * 2 + 1);
      rc.setFromCamera(ndc, v.camera);
      const hit = rc.intersectObjects(v.meshes, false)[0];
      out.push({ px: x, py: y, name: hit ? hit.object.name : '(空)', mat: hit ? (hit.object.material && hit.object.material.name) : '',
        p: hit ? [hit.point.x, hit.point.y, hit.point.z].map(n => +n.toFixed(3)) : null });
    }
    return out;
  }, PX, PY, PZ, TX, TY, TZ, PTS);
  for (const r of rows) console.log(String(r.px).padStart(5), String(r.py).padStart(5), '->', String(r.name).padEnd(22), String(r.mat).padEnd(10), r.p ? r.p.join(',') : '');
  await b.close(); server.close();
})();
