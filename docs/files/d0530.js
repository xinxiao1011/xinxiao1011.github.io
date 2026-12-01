// 探吸盘：把 工作台_工装01 的三角面按 6mm 体素连通聚类，找出腹下那组吸盘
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
  await new Promise(r => server.listen(9296, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
  pg.on('pageerror', e => console.log('[pageerror]', e.message));
  await pg.goto('http://127.0.0.1:9296/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 150000 });

  const out = await pg.evaluate(() => {
    const THREE = window.__THREE, tw = window.__twin;
    const m = tw.root.getObjectByName('工作台_工装01');
    if (!m) return { err: 'not found', names: tw.meshes.map(o => o.name).filter(n => /工装01/.test(n)) };
    const g = m.geometry, pos = g.attributes.position;
    const nTri = pos.count / 3;
    m.updateWorldMatrix(true, false);
    const M = m.matrixWorld;

    // 世界坐标三角面
    const W = new Float64Array(nTri * 9);
    const v = new THREE.Vector3();
    for (let i = 0; i < nTri * 3; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(M);
      W[i * 3] = v.x; W[i * 3 + 1] = v.y; W[i * 3 + 2] = v.z;
    }
    const bb = new THREE.Box3();
    for (let i = 0; i < nTri; i++) {
      for (let k = 0; k < 3; k++) bb.expandByPoint(new THREE.Vector3(W[i * 9 + k * 3], W[i * 9 + k * 3 + 1], W[i * 9 + k * 3 + 2]));
    }

    // 体素连通聚类：6 mm 网格
    const Q = 1 / 0.006;
    const cell = new Map();          // voxel -> [triIdx]
    const triVox = [];
    for (let i = 0; i < nTri; i++) {
      const s = new Set();
      for (let k = 0; k < 3; k++) {
        const x = Math.round(W[i * 9 + k * 3] * Q), y = Math.round(W[i * 9 + k * 3 + 1] * Q), z = Math.round(W[i * 9 + k * 3 + 2] * Q);
        s.add(x + ',' + y + ',' + z);
      }
      triVox.push([...s]);
      for (const key of s) { if (!cell.has(key)) cell.set(key, []); cell.get(key).push(i); }
    }
    const parent = new Int32Array(nTri); for (let i = 0; i < nTri; i++) parent[i] = i;
    const find = a => { while (parent[a] !== a) { parent[a] = parent[parent[a]]; a = parent[a]; } return a; };
    const uni = (a, b) => { a = find(a); b = find(b); if (a !== b) parent[b] = a; };
    // 同体素内互连
    for (const [, list] of cell) for (let i = 1; i < list.length; i++) uni(list[0], list[i]);
    // 邻接体素互连（26 邻域）
    for (const [key, list] of cell) {
      const [x, y, z] = key.split(',').map(Number);
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) {
        if (!dx && !dy && !dz) continue;
        const k2 = (x + dx) + ',' + (y + dy) + ',' + (z + dz);
        const l2 = cell.get(k2); if (!l2) continue;
        for (const a of list) for (const c of l2) uni(a, c);
      }
    }
    const groups = new Map();
    for (let i = 0; i < nTri; i++) {
      const r = find(i);
      if (!groups.has(r)) groups.set(r, { n: 0, bb: new THREE.Box3() });
      const G = groups.get(r); G.n++;
      for (let k = 0; k < 3; k++) G.bb.expandByPoint(new THREE.Vector3(W[i * 9 + k * 3], W[i * 9 + k * 3 + 1], W[i * 9 + k * 3 + 2]));
    }
    const list = [...groups.values()].sort((a, b) => b.n - a.n).map(G => ({
      n: G.n,
      min: G.bb.min.toArray().map(x => +x.toFixed(3)),
      max: G.bb.max.toArray().map(x => +x.toFixed(3)),
      size: G.bb.getSize(new THREE.Vector3()).toArray().map(x => +x.toFixed(3)),
    }));

    // 找包含 (−0.443, 1.83, 0.871) 的那簇
    const P = { x: -0.443, y: 1.83, z: 0.871 };
    let hitIdx = -1;
    for (let i = 0; i < nTri; i++) {
      const p0 = new THREE.Vector3(W[i * 9], W[i * 9 + 1], W[i * 9 + 2]);
      const p1 = new THREE.Vector3(W[i * 9 + 3], W[i * 9 + 4], W[i * 9 + 5]);
      const p2 = new THREE.Vector3(W[i * 9 + 6], W[i * 9 + 7], W[i * 9 + 8]);
      const c = p0.clone().add(p1).add(p2).multiplyScalar(1 / 3);
      if (Math.abs(c.x - P.x) < 0.05 && Math.abs(c.y - P.y) < 0.06 && Math.abs(c.z - P.z) < 0.05) { hitIdx = i; break; }
    }
    const cupRoot = hitIdx >= 0 ? find(hitIdx) : -1;
    const cup = cupRoot >= 0 ? groups.get(cupRoot) : null;

    // y 轴切片：在吸盘轴线 ±40mm 内，统计每 5mm 的水平截面范围
    const AX = { x: -0.443, z: 0.871 };
    const prof = [];
    for (let y = 1.80; y <= 2.10; y += 0.002) {
      let rmax = 0, cnt = 0;
      for (let i = 0; i < nTri; i++) {
        for (let k = 0; k < 3; k++) {
          const Y = W[i * 9 + k * 3 + 1];
          if (Y < y || Y >= y + 0.002) continue;
          const dx = W[i * 9 + k * 3] - AX.x, dz = W[i * 9 + k * 3 + 2] - AX.z;
          const r = Math.hypot(dx, dz);
          if (r > 0.13) continue;
          cnt++; if (r > rmax) rmax = r;
        }
      }
      if (cnt) prof.push({ y: +y.toFixed(3), n: cnt, rmax: +(rmax * 1000).toFixed(1) });
    }

    return {
      name: m.name, tris: nTri, material: m.material.name,
      worldMin: bb.min.toArray().map(x => +x.toFixed(3)),
      worldMax: bb.max.toArray().map(x => +x.toFixed(3)),
      localMatrix: M.elements.map(x => +x.toFixed(5)),
      clusters: list.slice(0, 12),
      nClusters: list.length,
      cupCluster: cup ? { n: cup.n, min: cup.bb.min.toArray().map(x => +x.toFixed(3)), max: cup.bb.max.toArray().map(x => +x.toFixed(3)) } : null,
      profile: prof,
    };
  });
  console.log(JSON.stringify(out, null, 1));
  await b.close(); server.close();
})();
