// 在工装01 腹下窗口里统计顶点 x 分布，判断 U 形抱箍两臂的实际位置
// node probe_cup_x.js
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/Desktop/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
(async () => {
  await new Promise(r => server.listen(9145, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 800, height: 600 });
  await pg.goto('http://127.0.0.1:9145/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  const out = await pg.evaluate(async () => {
    const THREE = await import('/lib/three.module.min.js');
    const v = window.__twin, o = v.scene.getObjectByName('工作台_工装01');
    o.updateMatrixWorld(true);
    const pos = o.geometry.attributes.position, M = o.matrixWorld, p = new THREE.Vector3();
    const bins = new Map(), ybins = new Map();
    for (let i = 0; i < pos.count; i++) {
      p.fromBufferAttribute(pos, i).applyMatrix4(M);
      // 腹下窗口：x −0.443±90mm、z 0.871±60mm、y 1.80~2.00
      if (Math.abs(p.x + 0.443) > 0.09 || Math.abs(p.z - 0.871) > 0.06 || p.y < 1.80 || p.y > 2.00) continue;
      const kx = Math.round((p.x + 0.443) * 1000 / 4) * 4;   // 4 mm 分箱
      const ky = Math.round(p.y * 1000 / 5) * 5;
      bins.set(kx, (bins.get(kx) || 0) + 1);
      ybins.set(ky, (ybins.get(ky) || 0) + 1);
    }
    const ks = [...bins.keys()].sort((a, b) => a - b);
    const ys = [...ybins.keys()].sort((a, b) => a - b);
    return { x: ks.map(k => [k, bins.get(k)]), y: ys.map(k => [k, ybins.get(k)]) };
  });
  console.log('x 相对 −0.443 的分布 (mm: 顶点数)');
  console.log(out.x.map(([k, n]) => `${k}:${n}`).join('  '));
  console.log('y 分布 (mm: 顶点数)');
  console.log(out.y.map(([k, n]) => `${k}:${n}`).join('  '));
  await b.close(); server.close();
})();
