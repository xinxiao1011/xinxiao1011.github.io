// 第 104 轮：旧固定盘精确边界 —— 只用「板侧壁 + 板面」的三角面，排除台板下表面
// node tools/qa/_cup104_board.js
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
  await new Promise(r => server.listen(9334, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 600000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
  const errs = []; pg.on('pageerror', e => errs.push('[pageerror] ' + e.message));
  await pg.goto('http://127.0.0.1:9334/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });

  const out = await pg.evaluate(() => {
    const THREE = window.__THREE, tw = window.__twin;
    tw.root.updateMatrixWorld(true);
    const r4 = n => +n.toFixed(4);
    const AX = -0.4425, AZ = 0.871;
    const A = new THREE.Vector3(), Bv = new THREE.Vector3(), C = new THREE.Vector3(), V = new THREE.Vector3();
    const N = 66, CELL = 0.001;          // 1 mm 格，覆盖 ±33 mm
    const G = new Map();
    // 只看 2.0810~2.0900（板的中段：只有侧壁，没有上下表面），限定轴心 45 mm 内
    let nWall = 0;
    const wb = new THREE.Box3();
    // 再看 2.0790~2.0820 层（板下表面）与 2.0900~2.0930（板上表面）
    const layers = { low: { n: 0, bb: new THREE.Box3() }, mid: { n: 0, bb: new THREE.Box3() }, hi: { n: 0, bb: new THREE.Box3() } };
    tw.scene.traverse(o => {
      if (!o.isMesh || !/^BATCH_/.test(o.name)) return;
      const g = o.geometry, pos = g.attributes.position, idx = g.index; if (!idx) return;
      const m = o.matrixWorld;
      for (let i = 0; i < idx.count; i += 3) {
        A.fromBufferAttribute(pos, idx.getX(i)).applyMatrix4(m);
        Bv.fromBufferAttribute(pos, idx.getX(i + 1)).applyMatrix4(m);
        C.fromBufferAttribute(pos, idx.getX(i + 2)).applyMatrix4(m);
        V.set((A.x + Bv.x + C.x) / 3, (A.y + Bv.y + C.y) / 3, (A.z + Bv.z + C.z) / 3);
        const dx = V.x - AX, dz = V.z - AZ, r = Math.hypot(dx, dz);
        if (r > 0.045) continue;
        if (V.y >= 2.0812 && V.y <= 2.0898) {
          nWall++;
          wb.expandByPoint(V);
          const u = Math.round(dx / CELL) + N / 2, w = Math.round(dz / CELL) + N / 2;
          if (u >= 0 && u < N && w >= 0 && w < N) G.set(u * N + w, (G.get(u * N + w) || 0) + 1);
        }
        for (const [k, lo, hi] of [['low', 2.0790, 2.0812], ['mid', 2.0812, 2.0898], ['hi', 2.0898, 2.0932]]) {
          if (V.y >= lo && V.y < hi) { layers[k].n++; layers[k].bb.expandByPoint(V); }
        }
      }
    });
    const rows = [];
    for (let w = 0; w < N; w++) {
      let s = '';
      for (let u = 0; u < N; u++) { const v = G.get(u * N + w) || 0; s += v === 0 ? '.' : v < 1 ? '.' : v < 3 ? '+' : '#'; }
      rows.push(s);
    }
    const bbOut = bb => ({ x: [r4(bb.min.x), r4(bb.max.x)], y: [r4(bb.min.y), r4(bb.max.y)], z: [r4(bb.min.z), r4(bb.max.z)] });
    return {
      nWall, wall: bbOut(wb),
      low: { n: layers.low.n, bb: bbOut(layers.low.bb) },
      mid: { n: layers.mid.n, bb: bbOut(layers.mid.bb) },
      hi: { n: layers.hi.n, bb: bbOut(layers.hi.bb) },
      rows,
      mm: n => 0,
    };
  });
  console.log(JSON.stringify(out));
  if (errs.length) console.log('--- errs ---\n' + errs.join('\n'));
  await b.close(); server.close();
})();
