// 在 工装01 的几何里找最低处那一块（吸盘圆盘）：按 y 分层统计 x/z 分布
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
(async () => {
  await new Promise(r => server.listen(9160, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1100, height: 900 });
  await pg.goto('http://127.0.0.1:9160/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  const out = await pg.evaluate(() => {
    const v = window.__twin;
    const mesh = v.root.getObjectByName('工作台_工装01');
    const g = mesh.geometry, pos = g.attributes.position;
    if (!g.boundingBox) g.computeBoundingBox();
    const bb = g.boundingBox;
    const n = pos.count;
    // 按 2mm 分层统计（局部 1 单位 = 1000mm）
    const layers = new Map();
    for (let i = 0; i < n; i++) {
      const y = pos.getY(i), x = pos.getX(i), z = pos.getZ(i);
      const k = Math.floor((y - bb.min.y) * 500);   // 2mm 一层
      let o = layers.get(k);
      if (!o) { o = { cnt: 0, x0: 1e9, x1: -1e9, z0: 1e9, z1: -1e9, sx: 0, sz: 0 }; layers.set(k, o); }
      o.cnt++; o.sx += x; o.sz += z;
      if (x < o.x0) o.x0 = x; if (x > o.x1) o.x1 = x;
      if (z < o.z0) o.z0 = z; if (z > o.z1) o.z1 = z;
    }
    const rows = [];
    for (const [k, o] of layers) {
      rows.push({ mm: +(k * 2).toFixed(0), cnt: o.cnt, cx: +(o.sx / o.cnt).toFixed(4), cz: +(o.sz / o.cnt).toFixed(4), dx: +((o.x1 - o.x0) * 1000).toFixed(0), dz: +((o.z1 - o.z0) * 1000).toFixed(0) });
    }
    rows.sort((a, b2) => a.mm - b2.mm);
    return { bb: { min: bb.min.toArray().map(x => +x.toFixed(4)), max: bb.max.toArray().map(x => +x.toFixed(4)) }, rows: rows.slice(0, 30) };
  });
  console.log('bb', JSON.stringify(out.bb));
  console.log('分层（距最低点 mm, 顶点数, 中心 x/z, 跨度 mm）:');
  for (const r of out.rows) console.log(String(r.mm).padStart(4), String(r.cnt).padStart(6), 'c=(' + r.cx + ',' + r.cz + ')', 'span=' + r.dx + '×' + r.dz);
  await b.close(); server.close();
})();
