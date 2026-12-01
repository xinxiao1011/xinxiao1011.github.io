// 第 104 轮：旧固定盘精确轮廓 —— 1mm 分层 / 大范围俯视图 / 沿轴射线
// node tools/qa/_cup104_disc.js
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
  await new Promise(r => server.listen(9332, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
  const errs = []; pg.on('pageerror', e => errs.push('[pageerror] ' + e.message));
  await pg.goto('http://127.0.0.1:9332/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 150000 });

  const out = await pg.evaluate(() => {
    const THREE = window.__THREE, tw = window.__twin;
    tw.root.updateMatrixWorld(true);
    const r4 = n => +n.toFixed(4);
    const AX = -0.4425, AZ = 0.871;
    const A = new THREE.Vector3(), Bv = new THREE.Vector3(), C = new THREE.Vector3(), V = new THREE.Vector3();

    // ① 1 mm 分层：y 2.05~2.15，统计 x/z 范围（不限半径，但限制在轴心 140 mm 内）
    const L = new Map();
    // ② 俯视占据：y 2.070~2.106 的三角面，2 mm 格，覆盖 ±0.13
    const G = new Map();
    const N = 66, CELL = 0.002;
    tw.scene.traverse(o => {
      if (!o.isMesh || !/^BATCH_/.test(o.name)) return;
      const g = o.geometry, pos = g.attributes.position, idx = g.index; if (!idx) return;
      const m = o.matrixWorld;
      for (let i = 0; i < idx.count; i += 3) {
        A.fromBufferAttribute(pos, idx.getX(i)).applyMatrix4(m);
        Bv.fromBufferAttribute(pos, idx.getX(i + 1)).applyMatrix4(m);
        C.fromBufferAttribute(pos, idx.getX(i + 2)).applyMatrix4(m);
        V.set((A.x + Bv.x + C.x) / 3, (A.y + Bv.y + C.y) / 3, (A.z + Bv.z + C.z) / 3);
        const dx = V.x - AX, dz = V.z - AZ;
        if (Math.abs(dx) > 0.14 || Math.abs(dz) > 0.14) continue;
        if (V.y < 2.050 || V.y > 2.150) continue;
        const k = Math.floor(V.y / 0.001);
        let e = L.get(k);
        if (!e) { e = { y: k * 0.001, n: 0, x: [9, -9], z: [9, -9], rmax: 0, mesh: {} }; L.set(k, e); }
        e.n++; e.x = [Math.min(e.x[0], V.x), Math.max(e.x[1], V.x)];
        e.z = [Math.min(e.z[0], V.z), Math.max(e.z[1], V.z)];
        e.rmax = Math.max(e.rmax, Math.hypot(dx, dz));
        e.mesh[o.name] = (e.mesh[o.name] || 0) + 1;
        // 俯视图只取固定盘板厚区间
        if (V.y > 2.072 && V.y < 2.104) {
          const u = Math.round(dx / CELL) + N / 2, w = Math.round(dz / CELL) + N / 2;
          if (u >= 0 && u < N && w >= 0 && w < N) {
            const kk = u * N + w; G.set(kk, (G.get(kk) || 0) + 1);
          }
        }
      }
    });
    const layers = [...L.values()].sort((a, b2) => a.y - b2.y).map(e => ({
      y: r4(e.y), n: e.n, x: [r4(e.x[0]), r4(e.x[1])], z: [r4(e.z[0]), r4(e.z[1])], rmax: r4(e.rmax), m: Object.keys(e.mesh)
    }));
    const rows = [];
    for (let w = 0; w < N; w++) {
      let s = '';
      for (let u = 0; u < N; u++) { const v = G.get(u * N + w) || 0; s += v === 0 ? '.' : v < 2 ? '-' : v < 5 ? '+' : v < 12 ? 'O' : '#'; }
      rows.push(s);
    }

    // ③ 沿轴向上/向下打射线（轴在板孔中心，会穿过孔 → 另外在 r=0.05 处补两条）
    const rc = new THREE.Raycaster();
    const shots = [];
    for (const [ox, oz, tag] of [[AX, AZ, 'axis'], [AX + 0.05, AZ, 'r50+x'], [AX, AZ + 0.05, 'r50+z'], [AX - 0.05, AZ - 0.05, 'corner']]) {
      for (const dir of [new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, -1, 0)]) {
        rc.set(new THREE.Vector3(ox, 2.30, oz), dir);
        rc.far = 1.0;
        const hits = rc.intersectObjects(tw.scene.children, true).filter(h => h.object.isMesh && h.object.visible !== false);
        shots.push({ tag, dir: dir.y > 0 ? 'up' : 'dn', hits: hits.slice(0, 4).map(h => ({ y: r4(h.point.y), n: h.object.name })) });
      }
    }

    // ④ 该区域所有独立件（非 BATCH）的 y 与名称（看有没有“固定盘”是独立件）
    const indep = [];
    tw.root.traverse(o => {
      if (!o.isMesh || /^BATCH_/.test(o.name)) return;
      const bb = new THREE.Box3().setFromObject(o);
      const dx = (bb.min.x + bb.max.x) / 2 - AX, dz = (bb.min.z + bb.max.z) / 2 - AZ;
      if (Math.abs(dx) < 0.16 && Math.abs(dz) < 0.16 && bb.max.y > 1.95 && bb.min.y < 2.15)
        indep.push({ n: o.name, y: [r4(bb.min.y), r4(bb.max.y)], x: [r4(bb.min.x), r4(bb.max.x)], z: [r4(bb.min.z), r4(bb.max.z)], vis: o.visible });
    });

    return { layers, rows, shots, indep };
  });
  console.log(JSON.stringify(out));
  if (errs.length) console.log('--- errs ---\n' + errs.join('\n'));
  await b.close(); server.close();
})();
