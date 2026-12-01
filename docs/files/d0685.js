// 末端放置台下「夹爪」本体聚类：只统计 工作台_工装01 与 BATCH_*，排除 FLOW_TOOL / FLOW_VAC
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
  await new Promise(r => server.listen(9313, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1000, height: 800 });
  pg.on('pageerror', e => console.log('[pageerror] ' + e.message));
  await pg.goto('http://127.0.0.1:9313/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 150000 });

  const out = await pg.evaluate(() => {
    const THREE = window.__THREE, tw = window.__twin;
    const box = new THREE.Box3(new THREE.Vector3(-0.40, 1.60, 0.72), new THREE.Vector3(-0.05, 2.12, 1.14));
    const V = 0.004;
    const vox = new Map();
    const a = new THREE.Vector3(), b2 = new THREE.Vector3(), c = new THREE.Vector3(), ctr = new THREE.Vector3();
    const meshes = [];
    tw.scene.traverse(o => {
      if (!o.isMesh) return;
      if (o.name === '工作台_工装01' || /^BATCH_/.test(o.name)) meshes.push(o);
    });
    for (const m of meshes) {
      const g = m.geometry, pos = g.attributes.position, idx = g.index;
      const n = idx ? idx.count : pos.count;
      for (let i = 0; i < n; i += 3) {
        const i0 = idx ? idx.getX(i) : i, i1 = idx ? idx.getX(i + 1) : i + 1, i2 = idx ? idx.getX(i + 2) : i + 2;
        a.fromBufferAttribute(pos, i0).applyMatrix4(m.matrixWorld);
        b2.fromBufferAttribute(pos, i1).applyMatrix4(m.matrixWorld);
        c.fromBufferAttribute(pos, i2).applyMatrix4(m.matrixWorld);
        ctr.copy(a).add(b2).add(c).multiplyScalar(1 / 3);
        if (!box.containsPoint(ctr)) continue;
        const k = Math.floor(ctr.x / V) + ',' + Math.floor(ctr.y / V) + ',' + Math.floor(ctr.z / V);
        let v = vox.get(k); if (!v) { v = { n: 0, meshes: new Set() }; vox.set(k, v); }
        v.n++; v.meshes.add(m.name);
      }
    }
    const keys = [...vox.keys()];
    const par = new Map(keys.map(k => [k, k]));
    const find = x => { while (par.get(x) !== x) { par.set(x, par.get(par.get(x))); x = par.get(x); } return x; };
    const uni = (x, y) => { x = find(x); y = find(y); if (x !== y) par.set(x, y); };
    for (const k of keys) {
      const [i, j, l] = k.split(',').map(Number);
      for (const d of [[1, 0, 0], [0, 1, 0], [0, 0, 1], [1, 1, 0], [1, 0, 1], [0, 1, 1]]) {
        const k2 = (i + d[0]) + ',' + (j + d[1]) + ',' + (l + d[2]);
        if (par.has(k2)) uni(k, k2);
      }
    }
    const groups = new Map();
    for (const k of keys) {
      const r = find(k), v = vox.get(k);
      let g = groups.get(r);
      if (!g) { g = { n: 0, min: [1e9, 1e9, 1e9], max: [-1e9, -1e9, -1e9], meshes: new Set(), vox: 0 }; groups.set(r, g); }
      g.n += v.n; g.vox++;
      for (const nm of v.meshes) g.meshes.add(nm);
      const [i, j, l] = k.split(',').map(Number);
      const p = [i * V, j * V, l * V];
      for (let q = 0; q < 3; q++) { g.min[q] = Math.min(g.min[q], p[q]); g.max[q] = Math.max(g.max[q], p[q] + V); }
    }
    return [...groups.values()].sort((x, y) => y.n - x.n).map(g => ({
      tris: g.n, vox: g.vox,
      min: g.min.map(v => +v.toFixed(3)), max: g.max.map(v => +v.toFixed(3)),
      size: g.max.map((v, q) => +(v - g.min[q]).toFixed(3)),
      meshes: [...g.meshes]
    }));
  });
  console.log(JSON.stringify(out, null, 1));
  await b.close(); server.close();
})();
