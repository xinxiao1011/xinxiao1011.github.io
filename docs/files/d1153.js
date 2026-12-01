// 探针：下料机械手末端「白色爪指」与场景其它实体的包围盒干涉普查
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
  await new Promise(r => server.listen(9313, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 900000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('http://127.0.0.1:9313/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1200);

  const out = await pg.evaluate(() => {
    const TH = window.__THREE || window.THREE;
    const v = window.__twin, scene = v.scene;
    const keep = scene.getObjectByName('下料机械手');
    const r = o => { const bb = new TH.Box3().setFromObject(o); return { o, bb }; };

    // 1) 找出下料机械手里所有白色爪指网格（材质名/颜色接近 0xE8E4D8 或 pla）
    const jawMeshes = [];
    keep.traverse(o => {
      if (!o.isMesh) return;
      o.updateWorldMatrix(true, false);
      const bb = new TH.Box3().setFromObject(o);
      const c = o.material && o.material.color;
      // 白色爪指：亮度高、接近中性/米白
      if (c && c.r > 0.72 && c.g > 0.70 && c.b > 0.62 && Math.abs(c.r - c.b) < 0.16) {
        jawMeshes.push({ name: o.name || '(unnamed)', bb, obj: o });
      }
    });

    const fmt = b2 => ({
      x: [+b2.min.x.toFixed(4), +b2.max.x.toFixed(4)],
      y: [+b2.min.y.toFixed(4), +b2.max.y.toFixed(4)],
      z: [+b2.min.z.toFixed(4), +b2.max.z.toFixed(4)],
    });

    // 爪指整体包络
    const jawBox = new TH.Box3();
    jawMeshes.forEach(m => jawBox.union(m.bb));

    // 2) 场景其它实体干涉普查（排除自身组、排除不可见、排除透明）
    const hits = [];
    scene.updateMatrixWorld(true);
    const all = [];
    scene.traverse(o => { if (o.isMesh) all.push(o); });
    for (const o of all) {
      let par = o, inKeep = false;
      while (par) { if (par === keep) { inKeep = true; break; } par = par.parent; }
      if (inKeep) continue;
      if (!o.visible) continue;
      let vis = true, p = o; while (p) { if (!p.visible) { vis = false; break; } p = p.parent; }
      if (!vis) continue;
      const mt = o.material;
      if (mt && (mt.transparent && mt.opacity < 0.5)) continue;
      const bb = new TH.Box3().setFromObject(o);
      if (!bb.intersectsBox(jawBox)) continue;
      const ov = jawBox.clone().intersect(bb);
      const sz = ov.getSize(new TH.Vector3());
      hits.push({
        name: o.name || '(无名)', parent: o.parent ? (o.parent.name || '') : '',
        ovmm: [+(sz.x * 1000).toFixed(1), +(sz.y * 1000).toFixed(1), +(sz.z * 1000).toFixed(1)],
        bb: fmt(bb),
      });
    }

    return {
      jawParts: jawMeshes.length,
      jawBox: fmt(jawBox),
      hits,
      sceneNames: (() => { const s = []; scene.children.forEach(c => s.push(c.name || '(根子件)')); return s; })(),
    };
  }).catch(e => ({ err: e.message }));

  console.log(JSON.stringify(out));
  console.log('pageerror: ' + (errs.length ? errs.join(' | ') : '无'));
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
