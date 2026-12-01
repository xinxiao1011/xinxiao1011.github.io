// 体素聚类（局部）→ 输出每个子块的世界包围盒，便于找到吸盘
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
(async () => {
  await new Promise(r => server.listen(9162, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1100, height: 900 });
  await pg.goto('http://127.0.0.1:9162/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  const out = await pg.evaluate(async () => {
    const THREE = await import('/lib/three.module.min.js');
    const v = window.__twin; v.scene.updateMatrixWorld(true);
    const mesh = v.root.getObjectByName('工作台_工装01');
    const g = mesh.geometry, pos = g.attributes.position;
    if (!g.boundingBox) g.computeBoundingBox();
    const bb = g.boundingBox, n = pos.count;
    const S = 0.004;
    const key = (i, j, k) => i + ',' + j + ',' + k;
    const cell = new Map(); const cells = [];
    const cid = new Int32Array(n);
    for (let i = 0; i < n; i++) {
      const ci = Math.floor((pos.getX(i) - bb.min.x) / S), cj = Math.floor((pos.getY(i) - bb.min.y) / S), ck = Math.floor((pos.getZ(i) - bb.min.z) / S);
      const k = key(ci, cj, ck); let id = cell.get(k);
      if (id === undefined) { id = cells.length; cell.set(k, id); cells.push({ ci, cj, ck }); }
      cid[i] = id;
    }
    const m = cells.length; const par = new Int32Array(m); for (let i = 0; i < m; i++) par[i] = i;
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
    for (let i = 0; i < n; i++) {
      const r = find(cid[i]), p = new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
      if (!G.has(r)) G.set(r, { min: new THREE.Vector3(1e9, 1e9, 1e9), max: new THREE.Vector3(-1e9, -1e9, -1e9), cnt: 0 });
      const o = G.get(r); o.cnt++; o.min.min(p); o.max.max(p);
    }
    const rows = [];
    for (const [, o] of G) {
      const s = o.max.clone().sub(o.min), c = o.min.clone().add(o.max).multiplyScalar(0.5);
      rows.push({ c: c.toArray().map(x => +x.toFixed(3)), y0: +o.min.y.toFixed(3), y1: +o.max.y.toFixed(3), mm: [s.x, s.y, s.z].map(x => +(x * 419).toFixed(0)), v: o.cnt });
    }
    rows.sort((a, b2) => a.y0 - b2.y0);
    const wb = new THREE.Box3().setFromObject(mesh);
    return { wb: { min: wb.min.toArray().map(x => +x.toFixed(3)), max: wb.max.toArray().map(x => +x.toFixed(3)) }, groups: rows.length, rows };
  });
  console.log('world bbox', JSON.stringify(out.wb), 'clusters', out.groups);
  for (const r of out.rows.filter(r => r.mm[0] < 200 && r.mm[1] < 200).slice(0, 24)) {
    console.log('y ' + r.y0 + '~' + r.y1 + ' c=' + r.c.join(',') + ' mm=' + r.mm.join('×') + ' v=' + r.v);
  }
  await b.close(); server.close();
})();
