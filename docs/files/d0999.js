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
  await new Promise(r => server.listen(9270, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1000, height: 760 });
  pg.on('pageerror', e => console.log('[pageerror] ' + e.message));
  await pg.goto('http://127.0.0.1:9270/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 700));
  const out = await pg.evaluate(() => {
    const v = window.__twin, THREE = window.__THREE, L = [];
    const m = v.root.getObjectByName('工作台_工装45');
    if (!m) return '找不到 工作台_工装45';
    const wb = new THREE.Box3().setFromObject(m);
    L.push('可见=' + m.visible + '  顶点=' + (m.geometry.attributes.position ? m.geometry.attributes.position.count : '?'));
    L.push('世界盒 x[' + wb.min.x.toFixed(4) + ',' + wb.max.x.toFixed(4) + '] y[' + wb.min.y.toFixed(4) + ',' + wb.max.y.toFixed(4) + '] z[' + wb.min.z.toFixed(4) + ',' + wb.max.z.toFixed(4) + ']');
    L.push('尺寸 ' + (wb.max.x - wb.min.x).toFixed(4) + ' x ' + (wb.max.y - wb.min.y).toFixed(4) + ' x ' + (wb.max.z - wb.min.z).toFixed(4));
    // 顶面地形：11x11 竖射线（只打本件）
    const rc = new THREE.Raycaster();
    L.push('顶面高程（行=z 前→后，列=x 左→右）：');
    const N = 11;
    for (let j = 0; j < N; j++) {
      const row = [];
      const pz = wb.min.z + (wb.max.z - wb.min.z) * (j + 0.5) / N;
      for (let i = 0; i < N; i++) {
        const px = wb.min.x + (wb.max.x - wb.min.x) * (i + 0.5) / N;
        rc.set(new THREE.Vector3(px, wb.max.y + 0.4, pz), new THREE.Vector3(0, -1, 0));
        const h = rc.intersectObject(m, true).filter(o => o.object.isMesh)[0];
        row.push(h ? h.point.y.toFixed(3).slice(1) : '----');
      }
      L.push('  z=' + pz.toFixed(3) + ' ' + row.join(' '));
    }
    // 各平面面积统计：按 y 值聚类命中点
    const hist = {};
    for (let j = 0; j < 40; j++) for (let i = 0; i < 40; i++) {
      const px = wb.min.x + (wb.max.x - wb.min.x) * (i + 0.5) / 40;
      const pz = wb.min.z + (wb.max.z - wb.min.z) * (j + 0.5) / 40;
      rc.set(new THREE.Vector3(px, wb.max.y + 0.4, pz), new THREE.Vector3(0, -1, 0));
      const h = rc.intersectObject(m, true).filter(o => o.object.isMesh)[0];
      if (!h) continue;
      const k = h.point.y.toFixed(2);
      hist[k] = (hist[k] || 0) + 1;
    }
    L.push('ytop 直方图（0.01 档，40×40 采样）: ' + Object.entries(hist).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, c]) => k + '→' + c).join('  '));
    const g = m.geometry.boundingBox || (m.geometry.computeBoundingBox(), m.geometry.boundingBox);
    L.push('geo bbox min=' + g.min.toArray().map(n => +n.toFixed(4)) + ' max=' + g.max.toArray().map(n => +n.toFixed(4)));
    return L.join('\n');
  });
  console.log(out);
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
