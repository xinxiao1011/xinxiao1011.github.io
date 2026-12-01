// 第 103 轮：新增的灯体空间（y 2.40~3.03）有没有被别的构件占用（三角面级，避免只看包围盒误判）
// 判据：灯头侧面 r≈76 mm、立柱侧面 r≈24 mm —— 在这两个圆柱「内部」（r<50 / r<15 mm）出现的
//       三角面只可能来自别的零件（灯自身表面都在外侧，端盖在区间之外）。
// node tools/qa/_lamp103_intrude.js
const puppeteer = require('puppeteer-core'), http = require('http'), path = require('path'), fs = require('fs');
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
  await new Promise(r => server.listen(9329, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 900000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
  await pg.goto('http://127.0.0.1:9329/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });

  const out = await pg.evaluate(() => {
    const THREE = window.__THREE, tw = window.__twin;
    const LX = -0.6019, LZ = -2.0842, MM = 0.00238555;
    const HEAD = [2.6600, 3.0100, 0.050];    // y0, y1, 排除半径（灯头侧面 76 mm 之内 50 mm）
    const POLE = [2.4000, 2.6400, 0.015];    // 立柱侧面 24 mm 之内 15 mm
    const hits = [];
    let scanned = 0;
    const a = new THREE.Vector3(), b2 = new THREE.Vector3(), c = new THREE.Vector3(), ctr = new THREE.Vector3();
    tw.scene.traverse(o => {
      if (!o.isMesh) return;
      const g = o.geometry, pos = g.attributes.position;
      if (!pos) return;
      if (!g.boundingBox) g.computeBoundingBox();
      const bb = g.boundingBox.clone().applyMatrix4(o.matrixWorld);
      if (bb.max.y < 2.40 || bb.min.y > 3.01) return;
      if (bb.min.x > LX + 0.1 || bb.max.x < LX - 0.1) return;
      if (bb.min.z > LZ + 0.1 || bb.max.z < LZ - 0.1) return;
      const idx = g.index, n = idx ? idx.count : pos.count;
      const m = o.matrixWorld;
      let cnt = 0;
      for (let i = 0; i < n; i += 3) {
        const i0 = idx ? idx.getX(i) : i, i1 = idx ? idx.getX(i + 1) : i + 1, i2 = idx ? idx.getX(i + 2) : i + 2;
        a.fromBufferAttribute(pos, i0).applyMatrix4(m);
        b2.fromBufferAttribute(pos, i1).applyMatrix4(m);
        c.fromBufferAttribute(pos, i2).applyMatrix4(m);
        ctr.copy(a).add(b2).add(c).multiplyScalar(1 / 3);
        const r = Math.hypot(ctr.x - LX, ctr.z - LZ);
        const inHead = ctr.y > HEAD[0] && ctr.y < HEAD[1] && r < HEAD[2];
        const inPole = ctr.y > POLE[0] && ctr.y < POLE[1] && r < POLE[2];
        if (inHead || inPole) cnt++;
      }
      scanned++;
      if (cnt) hits.push({ n: o.name, cnt, y: [+bb.min.y.toFixed(3), +bb.max.y.toFixed(3)] });
    });
    return { meshesScanned: scanned, hits, total: hits.reduce((s, h) => s + h.cnt, 0), lampDrop: tw.lampDrop };
  });
  console.log(JSON.stringify(out, null, 1));
  await b.close(); server.close();
})();
