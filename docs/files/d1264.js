// 第 85 轮：列出 工装99 周边（±40 mm）所有非合批实体，判断它周围还剩哪些件、谁是它的"原配"
const puppeteer = require('puppeteer-core'), http = require('http'), path = require('path'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  await new Promise(r => server.listen(9352, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 900000, args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
  await pg.goto('http://127.0.0.1:9352/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1500);
  const out = await pg.evaluate(() => {
    const TH = window.__THREE || window.THREE, v = window.__twin;
    v.scene.updateMatrixWorld(true);
    const mm = n => +(n * 1000).toFixed(1);
    const me = v.scene.getObjectByName('工作台_工装99');
    const bb = new TH.Box3().setFromObject(me);
    const q = bb.clone().expandByScalar(0.045);
    const rows = [];
    v.scene.traverse(o => {
      if (!o.isMesh || !o.geometry || /^BATCH/.test(o.name || '')) return;
      const ob = new TH.Box3().setFromObject(o);
      if (ob.isEmpty() || !ob.intersectsBox(q)) return;
      const gap = ['x', 'y', 'z'].map(k => +(Math.max(ob.min[k] - bb.max[k], bb.min[k] - ob.max[k]) * 1000).toFixed(1));
      rows.push({ n: o.name || '(无名)', vis: o.visible ? 1 : 0,
        box: `x ${mm(ob.min.x)}~${mm(ob.max.x)} y ${mm(ob.min.y)}~${mm(ob.max.y)} z ${mm(ob.min.z)}~${mm(ob.max.z)}`,
        gap, tris: o.geometry.index ? o.geometry.index.count / 3 : o.geometry.attributes.position.count / 3 });
    });
    rows.sort((a, b) => Math.max(...a.gap) - Math.max(...b.gap));
    return rows;
  });
  console.log('工装99 周边 45 mm 内的非合批件：');
  for (const r of out) console.log('  vis=' + r.vis, r.n.padEnd(20), String(r.tris).padStart(6), r.box.padEnd(70), 'gap', r.gap.join('/'));
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
