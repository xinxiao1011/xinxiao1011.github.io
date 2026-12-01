// 探针：爪口竖向区间内到底有什么实体（射线自上而下扫，只报真实 mesh 命中）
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
  await new Promise(r => server.listen(9314, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 900000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('http://127.0.0.1:9314/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1200);

  const out = await pg.evaluate(() => {
    const TH = window.__THREE || window.THREE;
    const v = window.__twin, scene = v.scene;
    scene.updateMatrixWorld(true);
    const rc = new TH.Raycaster();
    const K = 0.00238555, OX = 0.908, OY = 1.6979, OZ = 2.177;
    const W = (x, y, z) => new TH.Vector3(OX + x * K, OY + y * K, OZ + z * K);
    const meshes = []; scene.traverse(o => { if (o.isMesh) meshes.push(o); });

    // 爪指 footprint：x 局部 54..140，z 局部 -43..-9（比实际略放大 2mm 余量）
    const rows = [];
    for (let lx = 52; lx <= 142; lx += 10) {
      for (let lz = -45; lz <= -7; lz += 10) {
        const o = W(lx, 200, lz);              // 从高处往下打
        rc.set(o, new TH.Vector3(0, -1, 0));
        const hits = rc.intersectObjects(meshes, false).filter(h => h.object.visible);
        if (!hits.length) continue;
        const h = hits[0];
        const wy = o.y - h.distance;
        const ly = (wy - OY) / K;              // 命中的世界高度换算回局部 mm
        rows.push({ lx, lz, ly: +ly.toFixed(1), nm: h.object.name || '(无名)', dist: +h.distance.toFixed(3) });
      }
    }
    // 只保留落在爪指竖向区间（12..52 附近、含下方 40mm）内的命中
    const bad = rows.filter(r => r.ly > -40 && r.ly < 60);
    // 汇总：命中的最高点
    const top = rows.reduce((a, r) => (a === null || r.ly > a.ly ? r : a), null);
    return { total: rows.length, bad, top };
  }).catch(e => ({ err: e.message }));

  if (out.err) { console.log('ERR', out.err); }
  else {
    console.log('命中列数', out.total, ' 落在爪指区间内的', out.bad.length);
    const seen = {};
    for (const r of out.bad) { const k = r.nm; seen[k] = seen[k] || []; seen[k].push(r); }
    for (const k in seen) {
      const ys = seen[k].map(r => r.ly);
      console.log('  ' + k + '  局部 y ' + Math.min(...ys) + ' .. ' + Math.max(...ys) + ' mm  列数 ' + seen[k].length);
    }
    console.log('最高命中:', JSON.stringify(out.top));
  }
  console.log('pageerror: ' + (errs.length ? errs.join(' | ') : '无'));
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
