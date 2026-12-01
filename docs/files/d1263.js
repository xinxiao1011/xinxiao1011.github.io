// 探针：列出与「工装16 模块空间」相交的所有原始节点（判断需要剔除哪些）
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
  await new Promise(r => server.listen(9332, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 900000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('http://127.0.0.1:9332/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1500);

  const out = await pg.evaluate(() => {
    const TH = window.__THREE || window.THREE;
    const v = window.__twin; v.scene.updateMatrixWorld(true);
    const mm = n => Math.round(n * 1000);
    // 模块空间（世界 mm）：x 1260~1530, y 2030~2270, z 2030~2300
    const R = { x0: 1.260, x1: 1.530, y0: 2.030, y1: 2.270, z0: 2.030, z1: 2.300 };
    const rows = [];
    v.scene.traverse(o => {
      if (!o.isMesh) return;
      const bx = new TH.Box3().setFromObject(o);
      if (bx.isEmpty()) return;
      const hit = bx.max.x > R.x0 && bx.min.x < R.x1 && bx.max.y > R.y0 && bx.min.y < R.y1 && bx.max.z > R.z0 && bx.min.z < R.z1;
      if (!hit) return;
      rows.push({
        n: o.name || '(无名)', vis: o.visible,
        sz: [mm(bx.max.x - bx.min.x), mm(bx.max.y - bx.min.y), mm(bx.max.z - bx.min.z)],
        x: [mm(bx.min.x), mm(bx.max.x)], y: [mm(bx.min.y), mm(bx.max.y)], z: [mm(bx.min.z), mm(bx.max.z)],
      });
    });
    rows.sort((a, b) => (a.n > b.n ? 1 : -1));
    return rows;
  });
  console.log('=== 与工装16 模块空间相交的网格 ===');
  out.forEach(r => console.log(`${(r.n + '').padEnd(18)} vis=${r.vis ? 1 : 0}  尺寸 ${r.sz.join('×')}  x${r.x[0]}~${r.x[1]} y${r.y[0]}~${r.y[1]} z${r.z[0]}~${r.z[1]}`));
  console.log('合计 ' + out.length);
  console.log('pageerror: ' + (errs.length ? errs.join(' | ') : '无'));
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
