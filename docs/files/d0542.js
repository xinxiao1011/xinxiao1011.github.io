// 第 104 轮：吸盘位垂直剖面 —— 9 条竖线向上打射线，列出每一层命中
// node tools/qa/_cup104_sect.js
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
  await new Promise(r => server.listen(9336, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 600000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
  const errs = []; pg.on('pageerror', e => errs.push('[pageerror] ' + e.message));
  await pg.goto('http://127.0.0.1:9336/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });

  const out = await pg.evaluate(() => {
    const THREE = window.__THREE, tw = window.__twin;
    tw.root.updateMatrixWorld(true);
    const r4 = n => +n.toFixed(4);
    const AX = -0.4425, AZ = 0.871;
    const rc = new THREE.Raycaster();
    const lines = [];
    for (const dz of [-0.040, 0, 0.040]) lines.push({ tag: 'x线 z' + (AZ + dz).toFixed(3), o: [AX, AZ + dz], d: [1, 0, 0] });
    for (const dx of [-0.040, 0, 0.040]) lines.push({ tag: 'z线 x' + (AX + dx).toFixed(4), o: [AX + dx, AZ], d: [0, 0, 1] });
    // 竖线：从 y 1.55 向上，far 1.0 到 2.55
    const vert = [];
    for (const [dx, dz] of [[0, 0], [0.030, 0], [-0.030, 0], [0, 0.030], [0, -0.030], [0.020, 0.020], [-0.020, -0.020], [0.045, 0], [0, 0.045], [0.055, 0.025]]) {
      const o = new THREE.Vector3(AX + dx, 1.55, AZ + dz);
      rc.set(o, new THREE.Vector3(0, 1, 0)); rc.far = 1.1; rc.near = 0;
      const hits = rc.intersectObjects(tw.scene.children, true)
        .filter(h => h.object.isMesh && h.object.visible !== false);
      // 去重相邻同 y
      const list = [];
      for (const h of hits) {
        const y = r4(h.point.y);
        if (list.length && Math.abs(list[list.length - 1].y - y) < 0.0004) continue;
        list.push({ y, n: h.object.name, cn: (h.object.userData && h.object.userData.cn) || '' });
      }
      vert.push({ at: [r4(AX + dx), r4(AZ + dz)], hits: list });
    }

    // 逐 1mm 层统计 y 2.09~2.20（不限 r<0.16）
    const L = new Map();
    const A = new THREE.Vector3(), Bv = new THREE.Vector3(), C = new THREE.Vector3(), V = new THREE.Vector3();
    tw.scene.traverse(o => {
      if (!o.isMesh || !/^BATCH_/.test(o.name)) return;
      const g = o.geometry, pos = g.attributes.position, idx = g.index; if (!idx) return;
      const m = o.matrixWorld;
      for (let i = 0; i < idx.count; i += 3) {
        A.fromBufferAttribute(pos, idx.getX(i)).applyMatrix4(m);
        Bv.fromBufferAttribute(pos, idx.getX(i + 1)).applyMatrix4(m);
        C.fromBufferAttribute(pos, idx.getX(i + 2)).applyMatrix4(m);
        V.set((A.x + Bv.x + C.x) / 3, (A.y + Bv.y + C.y) / 3, (A.z + Bv.z + C.z) / 3);
        if (Math.hypot(V.x - AX, V.z - AZ) > 0.16) continue;
        if (V.y < 2.090 || V.y > 2.220) continue;
        const k = Math.floor(V.y / 0.002);
        let e = L.get(k);
        if (!e) { e = { y: k * 0.002, n: 0, x: [9, -9], z: [9, -9], rmax: 0 }; L.set(k, e); }
        e.n++; e.x = [Math.min(e.x[0], V.x), Math.max(e.x[1], V.x)];
        e.z = [Math.min(e.z[0], V.z), Math.max(e.z[1], V.z)];
        e.rmax = Math.max(e.rmax, Math.hypot(V.x - AX, V.z - AZ));
      }
    });
    const layers = [...L.values()].sort((a, b2) => a.y - b2.y)
      .map(e => ({ y: r4(e.y), n: e.n, x: [r4(e.x[0]), r4(e.x[1])], z: [r4(e.z[0]), r4(e.z[1])], rmax: r4(e.rmax) }));

    return { vert, layers };
  });
  console.log(JSON.stringify(out));
  if (errs.length) console.log('--- errs ---\n' + errs.join('\n'));
  await b.close(); server.close();
})();
