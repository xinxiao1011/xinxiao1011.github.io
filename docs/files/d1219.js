// 探针：STL 版下料机械手落位后的干涉检查 + 柱脚落地高度 + 与既有设备的间距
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
  await new Promise(r => server.listen(9344, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 900000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('http://127.0.0.1:9344/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1600);

  const out = await pg.evaluate(() => {
    const TH = window.__THREE || window.THREE;
    const v = window.__twin; v.scene.updateMatrixWorld(true);
    const f = n => +(n * 1000).toFixed(1);
    const G = v.unloadArm.group;
    const self = new Set(); G.traverse(o => o.isMesh && self.add(o));
    const box = new TH.Box3().setFromObject(G);
    const hits = [];
    v.scene.traverse(o => {
      if (!o.isMesh || self.has(o) || !o.visible) return;
      if (o.parent && o.parent.name === '下料机械手') return;
      if (/^BATCH_/.test(o.name || '')) return;        // 合批网格 bbox 覆盖全场，没有参考价值
      const bb = new TH.Box3().setFromObject(o);
      if (bb.isEmpty() || !bb.intersectsBox(box)) return;
      const sz = bb.getSize(new TH.Vector3());
      hits.push({ n: o.name || '(无名)', cn: o.userData.cn || '', tris: (o.geometry?.index?.count || o.geometry?.attributes?.position?.count || 0) / 3,
        x: [f(bb.min.x), f(bb.max.x)], y: [f(bb.min.y), f(bb.max.y)], z: [f(bb.min.z), f(bb.max.z)],
        size: [f(sz.x), f(sz.y), f(sz.z)] });
    });

    // 柱脚四角正下方：从上往下打射线，看落在什么高度（判断是否真的坐在台面上）
    const rc = new TH.Raycaster();
    const base = G.getObjectByName('下料机械手 · 柱脚底板与法兰');
    const bb = new TH.Box3().setFromObject(base);
    const pts = [];
    for (const sx of [0.12, 0.5, 0.88]) for (const sz of [0.12, 0.5, 0.88]) {
      const x = bb.min.x + (bb.max.x - bb.min.x) * sx;
      const z = bb.min.z + (bb.max.z - bb.min.z) * sz;
      rc.set(new TH.Vector3(x, bb.min.y + 0.002, z), new TH.Vector3(0, -1, 0));
      rc.far = 0.6;
      const hit = rc.intersectObjects(v.scene.children, true)
        .find(h => h.object.visible && !self.has(h.object));
      pts.push({ at: [f(x), f(z)], ground: hit ? f(hit.point.y) : null, by: hit ? (hit.object.userData.cn || hit.object.name) : '空' });
    }
    return { groupBox: { x: [f(box.min.x), f(box.max.x)], y: [f(box.min.y), f(box.max.y)], z: [f(box.min.z), f(box.max.z)] }, hits, ground: pts };
  });
  console.log('整组包围盒', JSON.stringify(out.groupBox));
  console.log('\n柱脚正下方射线（应略低于柱脚底面 = 台面/导轨）：');
  for (const g of out.ground) console.log('  ', g.at.join(','), '→ 落地 y', g.ground, ' 命中', g.by);
  console.log('\n与其包围盒相交的其它网格：' + (out.hits.length ? out.hits.length + ' 个' : '无'));
  for (const h of out.hits) console.log('  ', h.cn || h.n, h.tris, 'x', h.x.join('~'), 'y', h.y.join('~'), 'z', h.z.join('~'), 'size', h.size.join('×'));
  console.log('pageerror:', errs.length ? errs.join('\n') : '无');
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
