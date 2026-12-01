// 第 109 轮：列出「站在末端放置台上」的所有网格（bbox 完全在台面足迹内）
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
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
  await new Promise(r => server.listen(9391, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 600000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 800, height: 600 });
  await pg.goto('http://127.0.0.1:9391/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await wait(500);
  const res = await pg.evaluate(() => {
    const v = window.__twin, TH = window.__THREE;
    // 台体足迹（含 20mm 外扩）
    const F = { x0: -0.97, x1: -0.05, z0: 0.62, z1: 1.12, y0: 1.58, y1: 2.45 };
    const rows = [];
    v.scene.updateMatrixWorld(true);
    v.meshes.forEach(m => {
      if (!m.isMesh) return;
      const bb = new TH.Box3().setFromObject(m);
      const inside = bb.min.x > F.x0 && bb.max.x < F.x1 && bb.min.z > F.z0 && bb.max.z < F.z1
        && bb.min.y > F.y0 && bb.max.y < F.y1;
      if (!inside) return;
      const g = m.geometry;
      rows.push({ name: m.name, cn: m.userData.cn || '', mat: (m.material && m.material.name) || '',
        tris: g.index ? g.index.count / 3 : g.attributes.position.count / 3, vis: m.visible,
        bb: [bb.min.x, bb.min.y, bb.min.z, bb.max.x, bb.max.y, bb.max.z].map(x => +x.toFixed(4)) });
    });
    rows.sort((p, q) => p.bb[1] - q.bb[1]);
    return rows;
  });
  console.log('台上件', res.length, '件');
  let tot = 0;
  for (const r of res) { tot += r.tris; console.log(JSON.stringify(r)); }
  console.log('合计三角形', tot);
  await b.close(); server.close();
})();
