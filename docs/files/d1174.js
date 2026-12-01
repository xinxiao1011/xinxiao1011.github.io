// 探针：新夹爪模块的实测包围盒 + 与周围实体的干涉检查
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
  await new Promise(r => server.listen(9333, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 900000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('http://127.0.0.1:9333/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1500);

  const out = await pg.evaluate(() => {
    const TH = window.__THREE || window.THREE;
    const v = window.__twin; v.scene.updateMatrixWorld(true);
    const mm = n => +(n * 1000).toFixed(1);
    const g = v.unloadArm && v.unloadArm.group;
    if (!g) return { err: 'no unloadArm' };
    const res = { meshes: [], drop: (v.droppedParts || []).slice() };
    for (const key in v.unloadArm.meshes) {
      const m = v.unloadArm.meshes[key];
      const bx = new TH.Box3().setFromObject(m);
      if (bx.isEmpty()) { res.meshes.push({ k: key, empty: true }); continue; }
      res.meshes.push({
        k: key,
        x: [mm(bx.min.x), mm(bx.max.x)], y: [mm(bx.min.y), mm(bx.max.y)], z: [mm(bx.min.z), mm(bx.max.z)],
      });
    }
    // 目标框（工装16 实测，已被剔除，用常量比对）
    res.target = { x: [1329.6, 1508.6], y: [2043.5, 2154.9], z: [2048.0, 2278.6] };
    res.target11 = { x: [1281.2, 1335.3], y: [2252.7, 2541.4], z: [2119.7, 2249.1] };

    // 与场景里其它可见网格的 bbox 干涉（排除本机与合批大件）
    const mine = new Set();
    g.traverse(o => { if (o.isMesh) mine.add(o); });
    const jb = new TH.Box3().setFromObject(g);
    const hits = [];
    v.scene.traverse(o => {
      if (!o.isMesh || !o.visible || mine.has(o)) return;
      if (/^BATCH_/.test(o.name || '')) return;
      const bx = new TH.Box3().setFromObject(o);
      if (bx.isEmpty()) return;
      if (!jb.intersectsBox(bx)) return;
      const ix = Math.min(jb.max.x, bx.max.x) - Math.max(jb.min.x, bx.min.x);
      const iy = Math.min(jb.max.y, bx.max.y) - Math.max(jb.min.y, bx.min.y);
      const iz = Math.min(jb.max.z, bx.max.z) - Math.max(jb.min.z, bx.min.z);
      hits.push({ n: o.name || '(无名)', ov: [mm(ix * 1000) / 1000, mm(iy * 1000) / 1000, mm(iz * 1000) / 1000] });
    });
    res.hits = hits;
    return res;
  });

  if (out.err) { console.log('ERR', out.err); }
  else {
    console.log('已剔除：' + out.drop.join('、'));
    console.log('工装16 目标框  x ' + out.target.x.join('~') + '  y ' + out.target.y.join('~') + '  z ' + out.target.z.join('~'));
    console.log('工装11 目标框  x ' + out.target11.x.join('~') + '  y ' + out.target11.y.join('~') + '  z ' + out.target11.z.join('~'));
    console.log('\n子网格包围盒（世界 mm）：');
    out.meshes.forEach(m => {
      if (m.empty) { console.log('  ' + m.k + '  (空)'); return; }
      console.log(`  ${m.k.padEnd(10)} x ${m.x[0]}~${m.x[1]}   y ${m.y[0]}~${m.y[1]}   z ${m.z[0]}~${m.z[1]}`);
    });
    console.log('\n与其它可见实体的 bbox 相交：');
    if (!out.hits.length) console.log('  无');
    out.hits.forEach(h => console.log(`  ${h.n}  重叠 ${h.ov.join(' × ')} m`));
  }
  console.log('pageerror: ' + (errs.length ? errs.join(' | ') : '无'));
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
