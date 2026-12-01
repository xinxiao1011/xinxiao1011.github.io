// 第 85 轮：定位 工作台_工装99，量它自身的包围盒，并列出与它 bbox 相邻的所有实体，
// 判断它是否真的「悬空、无任何连接关系」。
const puppeteer = require('puppeteer-core'), http = require('http'), path = require('path'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  await new Promise(r => server.listen(9351, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 900000, args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1000, height: 760 });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('http://127.0.0.1:9351/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1600);
  const out = await pg.evaluate(() => {
    const TH = window.__THREE || window.THREE, v = window.__twin;
    v.scene.updateMatrixWorld(true);
    const mm = n => +(n * 1000).toFixed(1);
    const boxOf = o => { const bb = new TH.Box3().setFromObject(o); return bb.isEmpty() ? null : bb; };
    const fmt = bb => `x ${mm(bb.min.x)}~${mm(bb.max.x)}  y ${mm(bb.min.y)}~${mm(bb.max.y)}  z ${mm(bb.min.z)}~${mm(bb.max.z)}`;
    const tgt = [];
    v.scene.traverse(o => { if (o.isMesh && o.name === '工作台_工装99') tgt.push(o); });
    const res = { found: tgt.length, self: null, neighbors: [] };
    if (!tgt.length) return res;
    const me = tgt[0];
    const bb = boxOf(me);
    res.self = { vis: me.visible, parent: me.parent && me.parent.name, box: fmt(bb),
      tris: me.geometry && me.geometry.index ? me.geometry.index.count / 3 : (me.geometry ? me.geometry.attributes.position.count / 3 : 0) };
    // 放大 6 mm 再找相邻件
    const pad = 0.006, q = bb.clone().expandByScalar(pad);
    v.scene.traverse(o => {
      if (!o.isMesh || o === me || !o.visible) return;
      if (o.name === me.name) return;
      const ob = boxOf(o); if (!ob || !ob.intersectsBox(q)) return;
      // 计算三轴上的间隙（负值即重叠）
      const gap = ['x', 'y', 'z'].map(k => +(Math.max(ob.min[k] - bb.max[k], bb.min[k] - ob.max[k]) * 1000).toFixed(1));
      res.neighbors.push({ name: o.name || '(无名)', box: fmt(ob), gap,
        parent: o.parent && o.parent.name });
    });
    res.neighbors.sort((a, b) => Math.max(...a.gap) - Math.max(...b.gap));
    return res;
  });
  console.log('命中 工作台_工装99 的 mesh 数:', out.found);
  if (out.self) console.log('  自身', JSON.stringify(out.self, null, 0));
  console.log('\n6 mm 邻域内的其它可见件（gap 为三轴净距，负=重叠 / mm）:');
  for (const n of out.neighbors) console.log('  ', n.name.padEnd(22), n.box.padEnd(64), 'gap', n.gap.join(' / '));
  console.log('\npageerror:', errs.length ? errs.join('\n') : '无');
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
