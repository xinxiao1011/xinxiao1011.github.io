// 列出「末端放置台」板面上方所有零件（含世界包围盒 / 尺寸），用于认清哪些座位插着什么件
// node probe_plate.js [xmin xmax zmin zmax]  默认 = 整块放置台
const puppeteer = require('puppeteer-core'), http = require('http'), fs = require('fs'), path = require('path');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d);
  });
});
const box = process.argv.slice(2).map(Number);
const [x0, x1, z0, z1] = box.length === 4 ? box : [-1.00, -0.05, 0.60, 1.12];
(async () => {
  await new Promise(r => server.listen(9245, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
  await pg.goto('http://127.0.0.1:9245/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 600));
  const rows = await pg.evaluate(async (x0, x1, z0, z1) => {
    const THREE = await import('/lib/three.module.min.js');
    const v = window.__twin, out = [];
    const r3 = x => Math.round(x * 1000) / 1000;
    for (const m of v.meshes) {
      if (!m.isMesh || !m.geometry) continue;
      const bb = new THREE.Box3().setFromObject(m);
      if (!isFinite(bb.min.x)) continue;
      const c = bb.getCenter(new THREE.Vector3());
      const sz = bb.getSize(new THREE.Vector3());
      if (c.x < x0 || c.x > x1 || c.z < z0 || c.z > z1) continue;
      if (bb.max.y < 2.10 || bb.min.y > 2.62) continue;
      out.push({
        n: m.name, cn: m.userData.cn || '',
        c: [r3(c.x), r3(c.y), r3(c.z)],
        bb: [r3(bb.min.y), r3(bb.max.y)],
        size: [r3(sz.x), r3(sz.y), r3(sz.z)],
        parent: m.parent ? m.parent.name : '',
      });
    }
    out.sort((a, b) => a.c[0] - b.c[0]);
    return out;
  }, x0, x1, z0, z1);
  for (const r of rows) console.log(`${r.n}\t${r.cn}\tc=${r.c.join(',')}\ty=${r.bb[0]}~${r.bb[1]}\tsize=${r.size.join('×')}\tp=${r.parent}`);
  console.log('TOTAL', rows.length);
  await b.close(); server.close();
})();
