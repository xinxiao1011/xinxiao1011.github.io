// 台面01 上方净空细扫：x -0.62~-0.10 / z 0.56~1.10，上射线第一处遮挡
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
  await new Promise(r => server.listen(9274, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 900000, args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
  pg.on('pageerror', e => console.log('[err] ' + e.message));
  await pg.goto('http://127.0.0.1:9274/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1200);
  const L = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, out = [];
    const rc = new T.Raycaster(); v.scene.updateMatrixWorld(true);
    const targets = []; v.scene.traverse(o => { if (o.isMesh && o.visible !== false) targets.push(o); });
    const up = new T.Vector3(0, 1, 0), dn = new T.Vector3(0, -1, 0);
    const xs = [-0.62, -0.57, -0.52, -0.47, -0.42, -0.37, -0.32, -0.27, -0.22, -0.17];
    const zs = [0.56, 0.60, 0.64, 0.68, 0.72, 0.76, 0.80, 0.84, 0.88, 0.92, 0.96, 1.00, 1.05];
    out.push('上射线遮挡高度（--- = 2.50 内无遮挡）   z: ' + zs.map(z => z.toFixed(2).padStart(6)).join(''));
    for (const x of xs) {
      let line = `x=${x.toFixed(2)} `;
      for (const z of zs) {
        rc.set(new T.Vector3(x, 1.70, z), up); rc.far = 0.80;   // 到 2.50
        const h = rc.intersectObjects(targets, false).filter(q => q.distance > 0.001)[0];
        line += (h ? (1.70 + h.distance).toFixed(2) : ' --- ').padStart(6);
      }
      out.push(line);
    }
    out.push('');
    out.push('下射线（台面高度）');
    for (const x of xs) {
      let line = `x=${x.toFixed(2)} `;
      for (const z of zs) {
        rc.set(new T.Vector3(x, 2.60, z), dn); rc.far = 1.2;
        const h = rc.intersectObjects(targets, false).filter(q => q.distance > 0.001)[0];
        line += (h ? (2.60 - h.distance).toFixed(2) : ' --- ').padStart(6);
      }
      out.push(line);
    }
    return out;
  });
  console.log(L.join('\n'));
  await b.close(); server.close();
})();
