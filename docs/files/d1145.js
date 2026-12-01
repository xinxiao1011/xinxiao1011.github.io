// 诊断散热器（工装10）在 takeHeat 前后到底发生了什么
const puppeteer = require('puppeteer-core'), http = require('http'), path = require('path'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d);
  });
});
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  await new Promise(r => server.listen(9241, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 800 });
  pg.on('pageerror', e => console.log('[pageerror] ' + e.message));
  pg.on('console', m => { const t = m.text(); if (/dbg/.test(t)) console.log('[console] ' + t); });
  await pg.goto('http://127.0.0.1:9241/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1200);

  const out = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, fa = v.flowAction, f = n => +n.toFixed(5), L = [];
    const info = tag => {
      const o = v.heatSink;
      if (!o) return L.push(tag + ': 无 heatSink');
      v.scene.updateMatrixWorld(true);
      const bb = new T.Box3().setFromObject(o);
      const sz = new T.Vector3(); bb.getSize(sz);
      const P=o.parent;
      L.push(`${tag}\n  parent name="${P&&P.name}" type=${P&&P.type} uuid=${P&&P.uuid.slice(0,8)} ppos=${P?P.position.toArray().map(f):null} pscale=${P?P.scale.toArray().map(f):null}`);
      L.push(`  o.uuid=${o.uuid.slice(0,8)} mapU=${o.matrixAutoUpdate} geomVerts=${o.geometry?o.geometry.attributes.position.count:0}`);
      L.push(`  position=[${o.position.toArray().map(f)}] scale=[${o.scale.toArray().map(f)}] rot=[${[o.rotation.x,o.rotation.y,o.rotation.z].map(f)}]`);
      L.push(`  matrix=[${o.matrix.elements.map(f)}]`);
      L.push(`  worldBB min=[${bb.min.toArray().map(f)}] max=[${bb.max.toArray().map(f)}] size=[${sz.toArray().map(f)}]`);
    };
    // 同名对象有几个
    const same = [];
    v.scene.traverse(o => { if (o.name === '工作台_工装10') same.push(o.type + '/' + (o.parent && o.parent.name)); });
    L.push('同名对象: ' + JSON.stringify(same));
    L.push(`fa.heat name="${fa.heat&&fa.heat.name}" type=${fa.heat&&fa.heat.type} isScene=${fa.heat===v.scene} children=${fa.heat&&fa.heat.children.length}`);
    L.push(`fa.heatSink null? ${!fa.heatSink}  viewer.heatSink null? ${!v.heatSink}  same? ${fa.heatSink===v.heatSink}`);
    L.push(`v.root name="${v.root.name}" type=${v.root.type} isParentOfHeatSink=${v.heatSink?v.heatSink.parent===v.root:null}`);
    info('【加载后】');

    // hook takeHeat 看有没有被调用
    let called = 0, rets = [];
    const rawTake = fa.takeHeat.bind(fa);
    fa.takeHeat = (...a) => { called++; const r = rawTake(...a); rets.push(r); return r; };
    const rawRestore = fa.restoreAll ? fa.restoreAll.bind(fa) : null;
    // 跑前 4 段
    fa.trigger();
    let g = 0;
    while (fa.active && fa.seg < 4 && g < 3000) { fa.update(0.02); g++; }
    L.push(`takeHeat 被调用 ${called} 次，返回 ${JSON.stringify(rets)}`);
    info('【进入 seg4（takeHeat 之后）】');
    L.push('  手动 takeHeat 返回值 = ' + fa.takeHeat());
    const p2 = v.heatSink.parent;
    L.push(`  手动后 parent name="${p2 && p2.name}" type=${p2 && p2.type} children(heat)=${fa.heat.children.length}`);
    v.scene.updateMatrixWorld(true);
    const bb2 = new T.Box3().setFromObject(v.heatSink); const sz2 = new T.Vector3(); bb2.getSize(sz2);
    L.push(`  手动后 bb min=[${bb2.min.toArray().map(f)}] size=[${sz2.toArray().map(f)}]`);
    L.push(`  heat.pos=[${fa.heat.position.toArray().map(f)}] visible=${fa.heat.visible}`);

    // 再跑 2 段
    while (fa.active && fa.seg < 6 && g < 4000) { fa.update(0.02); g++; }
    info('【进入 seg6】');
    L.push(`  heat.pos=[${fa.heat.position.toArray().map(f)}]`);
    fa.active = false;
    return L.join('\n');
  });
  console.log(out);
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
