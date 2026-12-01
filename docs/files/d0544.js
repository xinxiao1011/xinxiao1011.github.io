// 第 104 轮：台面上表面那圈「固定盘」——0.5mm 分层 + 3mm 网格，找全所有同类板
// node tools/qa/_cup104_top.js
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d);
  });
});
(async () => {
  await new Promise(r => server.listen(9338, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 600000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
  const errs = []; pg.on('pageerror', e => errs.push('[pageerror] ' + e.message));
  await pg.goto('http://127.0.0.1:9338/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });

  const out = await pg.evaluate(() => {
    const THREE = window.__THREE, tw = window.__twin;
    tw.root.updateMatrixWorld(true);
    const r4 = n => +n.toFixed(4);
    const AX = -0.4425, AZ = 0.871;
    const A = new THREE.Vector3(), Bv = new THREE.Vector3(), C = new THREE.Vector3(), V = new THREE.Vector3();

    // ① 0.5 mm 层，y 2.100~2.145，r<0.10
    const L = new Map();
    tw.scene.traverse(o => {
      if (!o.isMesh || !/^BATCH_/.test(o.name)) return;
      const g = o.geometry, pos = g.attributes.position, idx = g.index; if (!idx) return;
      const m = o.matrixWorld;
      for (let i = 0; i < idx.count; i += 3) {
        A.fromBufferAttribute(pos, idx.getX(i)).applyMatrix4(m);
        Bv.fromBufferAttribute(pos, idx.getX(i + 1)).applyMatrix4(m);
        C.fromBufferAttribute(pos, idx.getX(i + 2)).applyMatrix4(m);
        V.set((A.x + Bv.x + C.x) / 3, (A.y + Bv.y + C.y) / 3, (A.z + Bv.z + C.z) / 3);
        if (Math.hypot(V.x - AX, V.z - AZ) > 0.10) continue;
        if (V.y < 2.100 || V.y > 2.145) continue;
        const k = Math.floor(V.y / 0.0005);
        let e = L.get(k);
        if (!e) { e = { y: k * 0.0005, n: 0, x: [9, -9], z: [9, -9], rmax: 0 }; L.set(k, e); }
        e.n++; e.x = [Math.min(e.x[0], V.x), Math.max(e.x[1], V.x)];
        e.z = [Math.min(e.z[0], V.z), Math.max(e.z[1], V.z)];
        e.rmax = Math.max(e.rmax, Math.hypot(V.x - AX, V.z - AZ));
      }
    });
    const layers = [...L.values()].sort((a, b2) => a.y - b2.y)
      .map(e => ({ y: r4(e.y), n: e.n, x: [r4(e.x[0]), r4(e.x[1])], z: [r4(e.z[0]), r4(e.z[1])], dx: r4(e.x[1] - e.x[0]), dz: r4(e.z[1] - e.z[0]), rmax: r4(e.rmax) }));

    // ② 3 mm 网格俯视：y 2.1195~2.1276
    const CELL = 0.003, N = 60;              // ±90 mm
    const G = new Map();
    tw.scene.traverse(o => {
      if (!o.isMesh || !/^BATCH_/.test(o.name)) return;
      const g = o.geometry, pos = g.attributes.position, idx = g.index; if (!idx) return;
      const m = o.matrixWorld;
      for (let i = 0; i < idx.count; i += 3) {
        A.fromBufferAttribute(pos, idx.getX(i)).applyMatrix4(m);
        Bv.fromBufferAttribute(pos, idx.getX(i + 1)).applyMatrix4(m);
        C.fromBufferAttribute(pos, idx.getX(i + 2)).applyMatrix4(m);
        V.set((A.x + Bv.x + C.x) / 3, (A.y + Bv.y + C.y) / 3, (A.z + Bv.z + C.z) / 3);
        if (V.y < 2.1195 || V.y > 2.1276) continue;
        const u = Math.round((V.x - AX) / CELL) + N / 2, w = Math.round((V.z - AZ) / CELL) + N / 2;
        if (u < 0 || u >= N || w < 0 || w >= N) continue;
        G.set(u * N + w, (G.get(u * N + w) || 0) + 1);
      }
    });
    const rows = [];
    for (let w = 0; w < N; w++) {
      let s = '';
      for (let u = 0; u < N; u++) {
        const v = G.get(u * N + w) || 0;
        s += v === 0 ? '.' : v < 2 ? '-' : v < 6 ? '+' : v < 20 ? 'O' : '#';
      }
      rows.push(s);
    }
    return { layers, rows, cellMM: +(CELL / 0.00238555).toFixed(2), spanMM: +(N * CELL / 0.00238555).toFixed(1) };
  });
  console.log(JSON.stringify(out));
  if (errs.length) console.log('--- errs ---\n' + errs.join('\n'));
  await b.close(); server.close();
})();
