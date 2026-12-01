/* 第 113 轮：探测末端放置台最左位正下方的净空（逐点向下射线）
 * 输出每列从台面下到 y=1.00 之间命中的所有面（y + 归属件），判断能挂多深
 */
const puppeteer = require('puppeteer-core');
const path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.stl': 'model/stl', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d);
  });
});
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  await new Promise(r => server.listen(9421, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 600000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage();
  await pg.setViewport({ width: 1000, height: 700 });
  await pg.goto('http://127.0.0.1:9421/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await wait(1200);
  const r = await pg.evaluate(() => {
    const v = window.__twin, TH = window.__THREE;
    const rc = new TH.Raycaster();
    const dir = new TH.Vector3(0, -1, 0);
    const targets = [];
    v.scene.traverse(o => { if (o.isMesh && o.geometry && o.visible) targets.push(o); });
    const out = [];
    // 最左位中心世界坐标：局部 (70, 536) → 世界
    const S = 2.386016545956327e-3;
    const OX = -0.9413, OY = 1.6502, OZ = 0.6526;
    const wx = lx => OX + lx * S, wz = lz => OZ + (lz - 445.6414490) * S;
    const cx = wx(70), cz = wz(536);
    for (const [dx, dz] of [[0, 0], [-0.03, 0], [0.03, 0], [0, -0.04], [0, 0.04]]) {
      const o = new TH.Vector3(cx + dx, 2.30, cz + dz);
      rc.set(o, dir);
      rc.far = 2.0;
      const hits = rc.intersectObjects(targets, false);
      const list = hits.filter(h => h.point.y < 2.20).map(h => ({
        y: +h.point.y.toFixed(4), mm: Math.round((h.point.y - 2.1202) / S),
        n: (h.object.userData && h.object.userData.cn) || h.object.name
      }));
      // 去重相邻
      const uniq = [];
      for (const h of list) if (!uniq.length || Math.abs(uniq[uniq.length - 1].y - h.y) > 0.0008) uniq.push(h);
      out.push({ dx: +dx.toFixed(3), dz: +dz.toFixed(3), hits: uniq.slice(0, 12) });
    }
    return { cx: +cx.toFixed(4), cz: +cz.toFixed(4), out };
  });
  console.log('最左位中心世界坐标', r.cx, r.cz);
  r.out.forEach(o => {
    console.log('--- offset x' + o.dx + ' z' + o.dz);
    o.hits.forEach(h => console.log('    y ' + h.y + '  (' + h.mm + ' mm)  ' + h.n));
  });
  await b.close(); server.close();
})();
