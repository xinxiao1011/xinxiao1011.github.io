// 4mm 体素连通聚类，列出 工装01 底部的各个子块
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
(async () => {
  await new Promise(r => server.listen(9161, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1100, height: 900 });
  await pg.goto('http://127.0.0.1:9161/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  const out = await pg.evaluate(() => {
    const v = window.__twin;
    const mesh = v.root.getObjectByName('工作台_工装01');
    const g = mesh.geometry, pos = g.attributes.position;
    if (!g.boundingBox) g.computeBoundingBox();
    const bb = g.boundingBox, n = pos.count;
    const S = 0.004;                               // 4mm 体素
    const key = (i, j, k) => i + ',' + j + ',' + k;
    const cell = new Map();                        // 体素 -> 索引
    const cellOfVert = new Int32Array(n);
    const cells = [];
    for (let i = 0; i < n; i++) {
      const ci = Math.floor((pos.getX(i) - bb.min.x) / S), cj = Math.floor((pos.getY(i) - bb.min.y) / S), ck = Math.floor((pos.getZ(i) - bb.min.z) / S);
      const k = key(ci, cj, ck);
      let id = cell.get(k);
      if (id === undefined) { id = cells.length; cell.set(k, id); cells.push({ ci, cj, ck, min: [1e9, 1e9, 1e9], max: [-1e9, -1e9, -1e9], cnt: 0 }); }
      cellOfVert[i] = id;
      const c = cells[id], p = [pos.getX(i), pos.getY(i), pos.getZ(i)];
      c.cnt++;
      for (let q = 0; q < 3; q++) { if (p[q] < c.min[q]) c.min[q] = p[q]; if (p[q] > c.max[q]) c.max[q] = p[q]; }
    }
    const m = cells.length;
    const par = new Int32Array(m); for (let i = 0; i < m; i++) par[i] = i;
    const find = (a) => { while (par[a] !== a) { par[a] = par[par[a]]; a = par[a]; } return a; };
    const uni = (a, b2) => { a = find(a); b2 = find(b2); if (a !== b2) par[b2] = a; };
    for (let id = 0; id < m; id++) {
      const c = cells[id];
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) {
        const nb = cell.get(key(c.ci + dx, c.cj + dy, c.ck + dz));
        if (nb !== undefined && nb !== id) uni(id, nb);
      }
    }
    const G = new Map();
    for (let id = 0; id < m; id++) {
      const r = find(id), c = cells[id];
      if (!G.has(r)) G.set(r, { min: [1e9, 1e9, 1e9], max: [-1e9, -1e9, -1e9], cnt: 0 });
      const o = G.get(r); o.cnt += c.cnt;
      for (let q = 0; q < 3; q++) { if (c.min[q] < o.min[q]) o.min[q] = c.min[q]; if (c.max[q] > o.max[q]) o.max[q] = c.max[q]; }
    }
    const rows = [];
    for (const [, o] of G) {
      const s = [o.max[0] - o.min[0], o.max[1] - o.min[1], o.max[2] - o.min[2]];
      rows.push({ c: [+(o.min[0] + s[0] / 2).toFixed(4), +(o.min[1] + s[1] / 2).toFixed(4), +(o.min[2] + s[2] / 2).toFixed(4)], y0: +(o.min[1] * 1000).toFixed(0), mm: s.map(x => +(x * 1000).toFixed(0)), v: o.cnt });
    }
    rows.sort((a, b2) => a.y0 - b2.y0);
    return { bb: { min: bb.min.toArray(), max: bb.max.toArray() }, groups: rows.length, rows };
  });
  console.log('clusters', out.groups);
  for (const r of out.rows) console.log('y0=' + String(r.y0).padStart(4) + 'mm c=' + r.c.join(',') + ' mm=' + r.mm.join('×') + ' v=' + r.v);
  await b.close(); server.close();
})();
