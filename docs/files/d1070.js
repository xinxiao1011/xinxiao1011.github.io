// 把吸盘的世界坐标换算成 工装01 几何 bbox 的归一化锚点 at
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
(async () => {
  await new Promise(r => server.listen(9164, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1100, height: 900 });
  await pg.goto('http://127.0.0.1:9164/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  const out = await pg.evaluate(async () => {
    const THREE = await import('/lib/three.module.min.js');
    const v = window.__twin; v.scene.updateMatrixWorld(true);
    const mesh = v.root.getObjectByName('工作台_工装01');
    if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
    const bb = mesh.geometry.boundingBox;
    const inv = mesh.matrixWorld.clone().invert();
    const toAt = (world) => {
      const l = new THREE.Vector3(...world).applyMatrix4(inv);
      return {
        local: l.toArray().map(n => +n.toFixed(4)),
        at: [0, 1, 2].map(k => +(((l.getComponent(k) - bb.min.getComponent(k)) / (bb.max.getComponent(k) - bb.min.getComponent(k)))).toFixed(4)),
      };
    };
    return {
      geoBB: { min: bb.min.toArray().map(n => +n.toFixed(4)), max: bb.max.toArray().map(n => +n.toFixed(4)) },
      disc: toAt([-0.443, 1.876, 0.871]),     // 吸盘圆盘中心（#ffd60a 块）
      collar: toAt([-0.443, 1.895, 0.871]),   // 圆盘上方台阶
      fork: toAt([-0.443, 1.94, 0.871]),
    };
  });
  console.log(JSON.stringify(out, null, 1));
  await b.close(); server.close();
})();
