// 第 85 轮：按「到 工装99 中心的距离」列出最近的 12 个部件（含合批组），看它原配还在不在
const puppeteer = require('puppeteer-core'), http = require('http'), path = require('path'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  await new Promise(r => server.listen(9353, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 900000, args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
  await pg.goto('http://127.0.0.1:9353/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1500);
  const out = await pg.evaluate(() => {
    const TH = window.__THREE || window.THREE, v = window.__twin;
    v.scene.updateMatrixWorld(true);
    const mm = n => +(n * 1000).toFixed(0);
    const me = v.scene.getObjectByName('工作台_工装99');
    const bb = new TH.Box3().setFromObject(me);
    const c = bb.getCenter(new TH.Vector3());
    const dist = ob => {
      const p = ob.getCenter(new TH.Vector3());
      const dx = Math.max(ob.min.x - c.x, 0, c.x - ob.max.x);
      const dy = Math.max(ob.min.y - c.y, 0, c.y - ob.max.y);
      const dz = Math.max(ob.min.z - c.z, 0, c.z - ob.max.z);
      return Math.hypot(dx, dy, dz) * 1000;
    };
    const rows = [];
    v.scene.traverse(o => {
      if (!o.isMesh || !o.geometry) return;
      const ob = new TH.Box3().setFromObject(o);
      if (ob.isEmpty()) return;
      rows.push({ n: o.name || '(无名)', vis: o.visible ? 1 : 0, d: +dist(ob).toFixed(1),
        box: `x ${mm(ob.min.x)}~${mm(ob.max.x)} y ${mm(ob.min.y)}~${mm(ob.max.y)} z ${mm(ob.min.z)}~${mm(ob.max.z)}` });
    });
    rows.sort((a, b) => a.d - b.d);
    return { ctr: [mm(c.x), mm(c.y), mm(c.z)], rows: rows.slice(0, 14) };
  });
  console.log('工装99 中心（世界 mm）:', out.ctr.join(', '));
  for (const r of out.rows) console.log('  d=' + String(r.d).padStart(7), 'vis=' + r.vis, r.n.padEnd(22), r.box);
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
