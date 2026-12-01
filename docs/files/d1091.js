// 焊接顶点后拆岛（non-indexed 几何），列出 工作台_工装01 的各个子块
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
(async () => {
  await new Promise(r => server.listen(9157, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 900 });
  await pg.goto('http://127.0.0.1:9157/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  const out = await pg.evaluate(async () => {
    const THREE = await import('/lib/three.module.min.js');
    const v = window.__twin; v.scene.updateMatrixWorld(true);
    const mm = 1 / 0.00238555;
    const mesh = v.root.getObjectByName('工作台_工装01');
    const g = mesh.geometry, pos = g.attributes.position, idx = g.index;
    const n = pos.count;
    const Q = 1e-4;
    const map = new Map();     // 焊接后 -> 代表点 index
    const rep = new Int32Array(n);
    const pts = [];
    for (let i = 0; i < n; i++) {
      const p = new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
      const k = Math.round(p.x / Q) + '_' + Math.round(p.y / Q) + '_' + Math.round(p.z / Q);
      let r = map.get(k);
      if (r === undefined) { r = pts.length; map.set(k, r); pts.push([p.x, p.y, p.z]); }
      rep[i] = r;
    }
    const m = pts.length;
    const parent = new Int32Array(m); for (let i = 0; i < m; i++) parent[i] = i;
    const find = (a) => { while (parent[a] !== a) { parent[a] = parent[parent[a]]; a = parent[a]; } return a; };
    const uni = (a, b) => { a = find(a); b = find(b); if (a !== b) parent[b] = a; };
    const tri = idx ? idx.count / 3 : n / 3;
    for (let t = 0; t < tri; t++) {
      const a = rep[idx ? idx.getX(t * 3) : t * 3], b2 = rep[idx ? idx.getX(t * 3 + 1) : t * 3 + 1], c = rep[idx ? idx.getX(t * 3 + 2) : t * 3 + 2];
      uni(a, b2); uni(a, c);
    }
    const G = new Map();
    for (let i = 0; i < m; i++) {
      const r = find(i);
      if (!G.has(r)) G.set(r, { min: [1e9, 1e9, 1e9], max: [-1e9, -1e9, -1e9], cnt: 0 });
      const o = G.get(r), p = pts[i]; o.cnt++;
      for (let k = 0; k < 3; k++) { if (p[k] < o.min[k]) o.min[k] = p[k]; if (p[k] > o.max[k]) o.max[k] = p[k]; }
    }
    const rows = [];
    for (const [, o] of G) {
      const s = [o.max[0] - o.min[0], o.max[1] - o.min[1], o.max[2] - o.min[2]];
      rows.push({ c: [+(o.min[0] + s[0] / 2).toFixed(3), +(o.min[1] + s[1] / 2).toFixed(3), +(o.min[2] + s[2] / 2).toFixed(3)], y0: +o.min[1].toFixed(3), y1: +o.max[1].toFixed(3), mm: s.map(x => +(x * mm).toFixed(0)), v: o.cnt });
    }
    rows.sort((a, b) => a.y0 - b.y0);
    return { verts: n, welded: m, isl: rows.length, rows };
  });
  console.log('verts', out.verts, 'welded', out.welded, 'islands', out.isl);
  for (const r of out.rows) console.log('y ' + r.y0 + '~' + r.y1 + ' c=' + r.c.join(',') + ' mm=' + r.mm.join('×') + ' v=' + r.v);
  await b.close(); server.close();
})();
