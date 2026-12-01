// 找"带通孔"的板件：统计每个 mesh 的边界边数量（只属于一个三角形的边）。
// 封闭体边界边=0；有洞的板边界边很多。再结合尺寸筛"竖直板"。
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => { let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html'; fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); }); });
(async () => {
  await new Promise(r => server.listen(9176, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 700, height: 500 });
  await pg.goto('http://127.0.0.1:9176/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  const rows = await pg.evaluate(() => {
    const v = window.__twin, k = 1 / (v.normalizeScale || 1);
    const out = [];
    v.root.traverse(o => {
      if (!o.isMesh || !o.geometry) return;
      if (o.name.startsWith('BATCH')) return;
      const g = o.geometry;
      const pos = g.attributes.position, idx = g.index;
      if (!pos) return;
      const n = pos.count;
      const triCount = idx ? idx.count / 3 : n / 3;
      if (triCount < 8) return;
      // 统计边界边
      const edgeMap = new Map();
      const key = (a, b) => a < b ? a + '_' + b : b + '_' + a;
      for (let t = 0; t < triCount; t++) {
        const i0 = idx ? idx.getX(t*3) : t*3, i1 = idx ? idx.getX(t*3+1) : t*3+1, i2 = idx ? idx.getX(t*3+2) : t*3+2;
        for (const [a, b] of [[i0,i1],[i1,i2],[i2,i0]]) {
          const kk = key(a,b);
          edgeMap.set(kk, (edgeMap.get(kk)||0)+1);
        }
      }
      let boundary = 0;
      edgeMap.forEach(c => { if (c === 1) boundary++; });
      if (boundary < 24) return;   // 有明显边界 = 板/有洞
      // 尺寸
      const bb = g.boundingBox || (g.computeBoundingBox(), g.boundingBox);
      const s = [bb.max.x-bb.min.x, bb.max.y-bb.min.y, bb.max.z-bb.min.z];
      const mx = Math.max(...s) * k;
      if (mx < 0.10) return;
      out.push({ n: o.name, mat: o.material && o.material.name, tri: triCount, boundary, s: s.map(x => (x*k).toFixed(3)) });
    });
    return out.sort((a,b) => b.boundary - a.boundary);
  });
  console.log(JSON.stringify(rows, null, 0));
  await b.close(); server.close();
})();
