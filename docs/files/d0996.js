const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    s.end(d);
  });
});
(async () => {
  await new Promise(r => server.listen(9263, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1000, height: 760 });
  pg.on('pageerror', e => console.log('[pageerror] ' + e.message));
  await pg.goto('http://127.0.0.1:9263/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 700));
  const out = await pg.evaluate(() => {
    const v = window.__twin, THREE = window.__THREE, L = [];
    const m = v.root.getObjectByName('工作台_工装105');
    const g = m.geometry.boundingBox || (m.geometry.computeBoundingBox(), m.geometry.boundingBox);
    const mw = m.matrixWorld;
    // 世界盒
    const wb = new THREE.Box3().setFromObject(m);
    L.push('世界盒 x[' + wb.min.x.toFixed(4) + ',' + wb.max.x.toFixed(4) + '] y[' + wb.min.y.toFixed(4) + ',' + wb.max.y.toFixed(4) + '] z[' + wb.min.z.toFixed(4) + ',' + wb.max.z.toFixed(4) + ']');
    // 候选：斜面中段 / 楔顶平台
    const rc = new THREE.Raycaster();
    const cands = [
      ['斜面中段', 0.450, 0.709],
      ['斜面上部', 0.490, 0.709],
      ['楔顶平台', 0.545, 0.709],
      ['斜面中段偏前', 0.450, 0.600],
      ['斜面中段偏后', 0.450, 0.820],
    ];
    for (const [nm, wx, wz] of cands) {
      rc.set(new THREE.Vector3(wx, wb.max.y + 0.3, wz), new THREE.Vector3(0, -1, 0));
      const h = rc.intersectObject(m, true).filter(o => o.object.isMesh)[0];
      if (!h) { L.push(nm + ' 无命中'); continue; }
      const world = h.point.clone();
      const local = world.clone().applyMatrix4(mw.clone().invert());
      const at = [
        (local.x - g.min.x) / (g.max.x - g.min.x),
        (local.y - g.min.y) / (g.max.y - g.min.y),
        (local.z - g.min.z) / (g.max.z - g.min.z),
      ];
      L.push(nm + ' 世界=(' + world.x.toFixed(4) + ',' + world.y.toFixed(4) + ',' + world.z.toFixed(4) + ')  at=[' + at.map(n => n.toFixed(4)).join(', ') + ']');
    }
    // 该点为锚点时，按 bbox 反算是否回到同一点
    L.push('---');
    L.push('几何 bbox min=' + g.min.toArray().map(n => +n.toFixed(4)) + ' max=' + g.max.toArray().map(n => +n.toFixed(4)));
    return L.join('\n');
  });
  console.log(out);
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
