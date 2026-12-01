// 对某个复合 mesh 做「按焊接顶点的连通块」分解，输出每块的世界包围盒（mm）与顶点数。
// node split_mesh.js 工作台_工装01
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/Desktop/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
const NODE = process.argv[2] || '工作台_工装01';
(async () => {
  await new Promise(r => server.listen(9139, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 800, height: 600 });
  await pg.goto('http://127.0.0.1:9139/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  const out = await pg.evaluate(async (NODE) => {
    const THREE = await import('/lib/three.module.min.js');
    const v = window.__twin;
    const o = v.scene.getObjectByName(NODE);
    if (!o) return { err: 'no ' + NODE };
    o.updateMatrixWorld(true);
    const g = o.geometry, pos = g.attributes.position, idx = g.index;
    const n = pos.count, M = o.matrixWorld;
    const p = new THREE.Vector3(), ws = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { p.fromBufferAttribute(pos, i).applyMatrix4(M); ws[i * 3] = p.x; ws[i * 3 + 1] = p.y; ws[i * 3 + 2] = p.z; }
    // 焊接：顶点坐标量化到 0.05 mm
    const key = new Map(), rep = new Int32Array(n);
    for (let i = 0; i < n; i++) {
      const k = `${Math.round(ws[i * 3] / 0.00005)}_${Math.round(ws[i * 3 + 1] / 0.00005)}_${Math.round(ws[i * 3 + 2] / 0.00005)}`;
      if (!key.has(k)) key.set(k, i);
      rep[i] = key.get(k);
    }
    const par = new Int32Array(n).map((_, i) => i);
    const find = (x) => { while (par[x] !== x) { par[x] = par[par[x]]; x = par[x]; } return x; };
    const uni = (a, c) => { a = find(a); c = find(c); if (a !== c) par[c] = a; };
    const tri = idx ? idx.count / 3 : n / 3;
    for (let t = 0; t < tri; t++) {
      const a = idx ? idx.getX(t * 3) : t * 3, b2 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1, c = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
      uni(rep[a], rep[b2]); uni(rep[a], rep[c]);
    }
    const groups = new Map();
    for (let i = 0; i < n; i++) {
      const r = find(rep[i]);
      if (!groups.has(r)) groups.set(r, { n: 0, min: [1e9, 1e9, 1e9], max: [-1e9, -1e9, -1e9] });
      const G = groups.get(r); G.n++;
      for (let k = 0; k < 3; k++) { G.min[k] = Math.min(G.min[k], ws[i * 3 + k]); G.max[k] = Math.max(G.max[k], ws[i * 3 + k]); }
    }
    const rows = [...groups.values()].map(G => {
      const mm = (x) => +(x * 1000).toFixed(1);
      return { n: G.n, x: [mm(G.min[0]), mm(G.max[0])], y: [mm(G.min[1]), mm(G.max[1])], z: [mm(G.min[2]), mm(G.max[2])],
        c: [mm((G.min[0] + G.max[0]) / 2), mm((G.min[1] + G.max[1]) / 2), mm((G.min[2] + G.max[2]) / 2)] };
    });
    rows.sort((a, p) => p.n - a.n);
    return { total: rows.length, rows, meshVerts: n };
  }, NODE);
  if (out.err) { console.log(out.err); }
  else {
    console.log(`${NODE}: verts ${out.meshVerts}, blocks ${out.total}`);
    out.rows.slice(0, 40).forEach(r => console.log(`v${String(r.n).padEnd(6)} x ${r.x[0]}~${r.x[1]}  y ${r.y[0]}~${r.y[1]}  z ${r.z[0]}~${r.z[1]}   c(${r.c.join(', ')})`));
  }
  await b.close(); server.close();
})();
