// 在零位姿态（J2=0/J3=0）下扫 J5，看法兰朝向（+Z）落在哪个方向
// node probe_j5.js
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
(async () => {
  await new Promise(r => server.listen(9195, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 600, height: 600 });
  await pg.goto('http://127.0.0.1:9195/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 700));
  const out = await pg.evaluate(() => {
    const v = window.__twin, THREE = window.__THREE;
    v.setAnimationPlaying(false);
    const YAX = new THREE.Vector3(0, 1, 0), XAX = new THREE.Vector3(1, 0, 0);
    const R = v.flowAction.rigs;
    const res = [];
    for (const j5deg of [-180, -135, -90, -45, 0, 45, 90, 135, 180]) {
      R.J1.quaternion.setFromAxisAngle(YAX, 0.2098);
      R.J2.quaternion.setFromAxisAngle(XAX, 0);
      R.J3.quaternion.setFromAxisAngle(XAX, 0);
      R.J5.quaternion.setFromAxisAngle(XAX, j5deg * Math.PI / 180);
      v.scene.updateMatrixWorld(true);
      const q = v.root.getObjectByName('RIG_J6').getWorldQuaternion(new THREE.Quaternion());
      const z = new THREE.Vector3(0, 0, 1).applyQuaternion(q).normalize();
      const down = new THREE.Vector3(0, -1, 0);
      res.push({ j5deg, dir: z.toArray().map(x => +x.toFixed(3)), fromDown: +(z.angleTo(down) * 180 / Math.PI).toFixed(1) });
    }
    return res;
  });
  console.table(out);
  await b.close(); server.close();
})();
