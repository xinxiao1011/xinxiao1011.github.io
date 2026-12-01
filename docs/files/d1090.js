// 拆解 工作台_工装01 的几何孤岛，找出「圆盘吸盘」那一块
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
(async () => {
  await new Promise(r => server.listen(9156, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 900 });
  await pg.goto('http://127.0.0.1:9156/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  const out = await pg.evaluate(async () => {
    const THREE = await import('/lib/three.module.min.js');
    const v = window.__twin; v.scene.updateMatrixWorld(true);
    const mm = 1 / 0.00238555;
    const mesh = v.root.getObjectByName('工作台_工装01');
    const g = mesh.geometry, pos = g.attributes.position, idx = g.index;
    const n = pos.count;
    const parent = new Int32Array(n); for (let i = 0; i < n; i++) parent[i] = i;
    const find = (a) => { while (parent[a] !== a) { parent[a] = parent[parent[a]]; a = parent[a]; } return a; };
    const uni = (a, b) => { a = find(a); b = find(b); if (a !== b) parent[b] = a; };
    const tri = idx ? idx.count / 3 : n / 3;
    for (let t = 0; t < tri; t++) {
      const a = idx ? idx.getX(t * 3) : t * 3, bb = idx ? idx.getX(t * 3 + 1) : t * 3 + 1, c = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
      uni(a, bb); uni(a, c);
    }
    const groups = new Map();
    for (let i = 0; i < n; i++) {
      const r = find(i);
      if (!groups.has(r)) groups.set(r, { min: [1e9, 1e9, 1e9], max: [-1e9, -1e9, -1e9], cnt: 0 });
      const o = groups.get(r); const p = new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
      o.cnt++;
      for (let k = 0; k < 3; k++) { const val = k === 0 ? p.x : k === 1 ? p.y : p.z; if (val < o.min[k]) o.min[k] = val; if (val > o.max[k]) o.max[k] = val; }
    }
    const rows = [];
    for (const [, o] of groups) {
      const s = [o.max[0] - o.min[0], o.max[1] - o.min[1], o.max[2] - o.min[2]];
      rows.push({ c: [o.min[0] + s[0] / 2, o.min[1] + s[1] / 2, o.min[2] + s[2] / 2].map(x => +x.toFixed(3)), y0: +o.min[1].toFixed(3), mm: s.map(x => +(x * mm).toFixed(0)), v: o.cnt });
    }
    rows.sort((a, b) => a.y0 - b.y0);
    return { total: n, isl: rows.length, rows, bb: new THREE.Box3().setFromObject(mesh).min.toArray().map(x => +x.toFixed(3)) };
  });
  console.log('verts', out.total, 'islands', out.isl, 'bbmin', out.bb);
  for (const r of out.rows) console.log('y0=' + r.y0 + ' c=' + r.c.join(',') + ' mm=' + r.mm.join('×') + ' v=' + r.v);
  await b.close(); server.close();
})();
