// 量末端放置台上那具「夹爪」的实际几何：世界坐标盒内的三角面 → 体素聚类 → 各块包围盒
// node tools/qa/_grip_probe.js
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
  await new Promise(r => server.listen(9310, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 900 });
  const errs = [];
  pg.on('pageerror', e => errs.push('[pageerror] ' + e.message));
  await pg.goto('http://127.0.0.1:9310/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 150000 });

  const out = await pg.evaluate(() => {
    const THREE = window.__THREE, tw = window.__twin;
    const CX = -0.193, CY = 1.868, CZ = 0.959;          // TOOL_POS
    const box = new THREE.Box3(
      new THREE.Vector3(CX - 0.16, CY - 0.24, CZ - 0.16),
      new THREE.Vector3(CX + 0.16, CY + 0.16, CZ + 0.16));

    const meshes = [];
    tw.scene.traverse(o => { if (o.isMesh && o.visible) meshes.push(o); });

    // 1) 哪些 mesh 与盒子相交
    const hits = [];
    for (const m of meshes) {
      if (m.userData.irbPart || m.userData.hmiPart) continue;
      if (!m.geometry) continue;
      const bb = new THREE.Box3().setFromObject(m);
      if (!bb.intersectsBox(box)) continue;
      hits.push({ n: m.name, cn: m.userData.cn || '', bb: [bb.min.toArray().map(v => +v.toFixed(4)), bb.max.toArray().map(v => +v.toFixed(4))] });
    }

    // 2) 盒内的三角面 → 0.005 m 体素 → 6 邻接连通聚类
    const V = 0.005, key = (i, j, k) => i + ',' + j + ',' + k;
    const vox = new Map();
    const a = new THREE.Vector3(), b2 = new THREE.Vector3(), c = new THREE.Vector3(), ctr = new THREE.Vector3();
    let tot = 0;
    for (const m of meshes) {
      if (!m.isMesh || !m.geometry.attributes.position) continue;
      if (m.userData.irbPart || m.userData.hmiPart) continue;
      if (m.name.startsWith('VAC_') || m.name === 'VACUUM_CUP') continue;
      const g = m.geometry, pos = g.attributes.position, idx = g.index;
      const mw = m.matrixWorld;
      const n = idx ? idx.count : pos.count;
      for (let i = 0; i < n; i += 3) {
        const i0 = idx ? idx.getX(i) : i, i1 = idx ? idx.getX(i + 1) : i + 1, i2 = idx ? idx.getX(i + 2) : i + 2;
        a.fromBufferAttribute(pos, i0).applyMatrix4(mw);
        b2.fromBufferAttribute(pos, i1).applyMatrix4(mw);
        c.fromBufferAttribute(pos, i2).applyMatrix4(mw);
        ctr.copy(a).add(b2).add(c).multiplyScalar(1 / 3);
        if (!box.containsPoint(ctr)) continue;
        tot++;
        const k = key(Math.floor(ctr.x / V), Math.floor(ctr.y / V), Math.floor(ctr.z / V));
        let v = vox.get(k); if (!v) { v = { n: 0, c: ctr.clone(), meshes: new Set() }; vox.set(k, v); }
        v.n++; v.meshes.add(m.name);
      }
    }
    // union-find over voxels
    const keys = [...vox.keys()];
    const par = new Map(keys.map(k => [k, k]));
    const find = x => { while (par.get(x) !== x) { par.set(x, par.get(par.get(x))); x = par.get(x); } return x; };
    const uni = (x, y) => { x = find(x); y = find(y); if (x !== y) par.set(x, y); };
    for (const k of keys) {
      const [i, j, l] = k.split(',').map(Number);
      for (const d of [[1, 0, 0], [0, 1, 0], [0, 0, 1]]) {
        const k2 = key(i + d[0], j + d[1], l + d[2]);
        if (par.has(k2)) uni(k, k2);
      }
    }
    const groups = new Map();
    for (const k of keys) {
      const r = find(k);
      let g = groups.get(r);
      if (!g) { g = { n: 0, min: [1e9, 1e9, 1e9], max: [-1e9, -1e9, -1e9], meshes: new Set(), vox: 0 }; groups.set(r, g); }
      const v = vox.get(k); g.n += v.n; g.vox++;
      for (const nm of v.meshes) g.meshes.add(nm);
      const [i, j, l] = k.split(',').map(Number);
      const p = [i * V, j * V, l * V];
      for (let q = 0; q < 3; q++) { g.min[q] = Math.min(g.min[q], p[q]); g.max[q] = Math.max(g.max[q], p[q] + V); }
    }
    const cl = [...groups.values()].sort((x, y) => y.n - x.n).map(g => ({
      tris: g.n, vox: g.vox,
      min: g.min.map(v => +v.toFixed(3)), max: g.max.map(v => +v.toFixed(3)),
      size: g.max.map((v, q) => +(v - g.min[q]).toFixed(3)),
      meshes: [...g.meshes].slice(0, 6)
    }));

    // 3) FLOW_TOOL / FLOW_VAC 现状
    const rep = {};
    for (const nm of ['FLOW_TOOL', 'FLOW_VAC']) {
      const o = tw.scene.getObjectByName(nm);
      if (!o) { rep[nm] = null; continue; }
      const bb = new THREE.Box3().setFromObject(o);
      const kids = [];
      o.traverse(m => { if (m.isMesh) { const q = new THREE.Box3().setFromObject(m); kids.push({ n: m.name, min: q.min.toArray().map(v => +v.toFixed(3)), max: q.max.toArray().map(v => +v.toFixed(3)) }); } });
      rep[nm] = { pos: o.position.toArray().map(v => +v.toFixed(4)), min: bb.min.toArray().map(v => +v.toFixed(3)), max: bb.max.toArray().map(v => +v.toFixed(3)), kids };
    }
    return { box: [box.min.toArray().map(v => +v.toFixed(3)), box.max.toArray().map(v => +v.toFixed(3))], tot, hits, clusters: cl, rep };
  });
  console.log(JSON.stringify(out, null, 1));
  if (errs.length) console.log(errs.join('\n'));
  await b.close(); server.close();
})();
