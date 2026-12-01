// 探针：按名称定位 工装11 / 工装16 / 台面2，输出世界包围盒与尺寸（mm）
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
  await new Promise(r => server.listen(9318, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 900000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('http://127.0.0.1:9318/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1500);

  const out = await pg.evaluate(() => {
    const TH = window.__THREE || window.THREE;
    const v = window.__twin, scene = v.scene;
    scene.updateMatrixWorld(true);
    const box = new TH.Box3();
    const mm = n => Math.round(n * 1000 * 10) / 10;
    const rows = [];
    scene.traverse(o => {
      const nm = o.name || '';
      if (!/^工作台_(工装11|工装16|工装45|台面2|台面02|台面_2)$/.test(nm)) return;
      box.setFromObject(o);
      if (box.isEmpty()) return;
      const sz = box.getSize(new TH.Vector3());
      let parentN = '', p = o.parent;
      while (p && !parentN) { if (p.name) parentN = p.name; p = p.parent; }
      rows.push({
        name: nm, type: o.type, parent: parentN,
        min: [mm(box.min.x), mm(box.min.y), mm(box.min.z)],
        max: [mm(box.max.x), mm(box.max.y), mm(box.max.z)],
        size: [mm(sz.x), mm(sz.y), mm(sz.z)],
        ctr: [mm((box.min.x + box.max.x) / 2), mm((box.min.y + box.max.y) / 2), mm((box.min.z + box.max.z) / 2)],
        pos: [mm(o.position.x), mm(o.position.y), mm(o.position.z)],
        rot: [o.rotation.x, o.rotation.y, o.rotation.z].map(r => +(r * 180 / Math.PI).toFixed(1)),
      });
    });
    // 顺便列出所有名字里带"工装"的，方便对照编号
    const all = [];
    scene.traverse(o => { if (o.name && /台面/.test(o.name)) all.push(o.name); });
    return { rows, allNames: [...new Set(all)].sort() };
  }).catch(e => ({ err: e.message }));

  if (out.err) { console.log('ERR', out.err); }
  else {
    console.log('=== 命中部件 ===');
    for (const r of out.rows) {
      console.log(`${r.name}  [${r.type}] parent=${r.parent}`);
      console.log(`   size(mm) x${r.size[0]} y${r.size[1]} z${r.size[2]}`);
      console.log(`   min x${r.min[0]} y${r.min[1]} z${r.min[2]}   max x${r.max[0]} y${r.max[1]} z${r.max[2]}`);
      console.log(`   ctr x${r.ctr[0]} y${r.ctr[1]} z${r.ctr[2]}   pos x${r.pos[0]} y${r.pos[1]} z${r.pos[2]} rot ${r.rot.join(',')}`);
    }
    console.log('\n=== 场景里所有带"工装"的名字 ===');
    console.log(out.allNames.join('  '));
  }
  console.log('pageerror: ' + (errs.length ? errs.join(' | ') : '无'));
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
