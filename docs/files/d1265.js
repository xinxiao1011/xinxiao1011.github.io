// 第 85 轮：看 工装99 正下方（同一 x/z 走廊）还有哪些独立件，判断这台「紧式夹爪」是否只剩它一片
const puppeteer = require('puppeteer-core'), http = require('http'), path = require('path'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  await new Promise(r => server.listen(9354, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 900000, args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
  await pg.goto('http://127.0.0.1:9354/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1500);
  const out = await pg.evaluate(() => {
    const TH = window.__THREE || window.THREE, v = window.__twin;
    v.scene.updateMatrixWorld(true);
    const mm = n => +(n * 1000).toFixed(0);
    // 走廊：x 1180~1420 / z 2040~2320 / y 1600~2300（工装99 正下方那一段）
    const box = new TH.Box3(new TH.Vector3(1.180, 1.600, 2.040), new TH.Vector3(1.420, 2.300, 2.320));
    const rows = [];
    v.scene.traverse(o => {
      if (!o.isMesh || !o.geometry) return;
      const ob = new TH.Box3().setFromObject(o);
      if (ob.isEmpty() || !ob.intersectsBox(box)) return;
      rows.push({ n: o.name || '(无名)', vis: o.visible ? 1 : 0,
        box: `x ${mm(ob.min.x)}~${mm(ob.max.x)} y ${mm(ob.min.y)}~${mm(ob.max.y)} z ${mm(ob.min.z)}~${mm(ob.max.z)}` });
    });
    // 部件清单里被删的
    return { rows, dropped: v.droppedParts || [] };
  });
  console.log('工装99 下方的独立件：');
  for (const r of out.rows) console.log('  vis=' + r.vis, r.n.padEnd(24), r.box);
  console.log('\n已剔除清单:', out.dropped.join('、'));
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
