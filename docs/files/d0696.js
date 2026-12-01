// 末端放置台下夹爪的竖向剖面：每 5 mm 一层，报 x/z 范围与面数（只统计 工作台_工装01）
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
  await new Promise(r => server.listen(9314, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
  pg.on('pageerror', e => console.log('[pageerror] ' + e.message));
  await pg.goto('http://127.0.0.1:9314/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 150000 });

  const out = await pg.evaluate(() => {
    const THREE = window.__THREE, tw = window.__twin;
    const mesh = tw.scene.getObjectByName('工作台_工装01');
    const g = mesh.geometry, pos = g.attributes.position, idx = g.index;
    const V0 = new THREE.Vector3(), V1 = new THREE.Vector3(), V2 = new THREE.Vector3(), C = new THREE.Vector3();
    const X0 = -0.32, X1 = -0.06, Z0 = 0.80, Z1 = 1.12, Y0 = 1.68, Y1 = 2.10, ST = 0.005;
    const rows = [];
    for (let y = Y0; y < Y1; y += ST) rows.push({ y: +y.toFixed(3), n: 0, xmin: 9, xmax: -9, zmin: 9, zmax: -9 });
    const n = idx ? idx.count : pos.count;
    for (let i = 0; i < n; i += 3) {
      const i0 = idx ? idx.getX(i) : i, i1 = idx ? idx.getX(i + 1) : i + 1, i2 = idx ? idx.getX(i + 2) : i + 2;
      V0.fromBufferAttribute(pos, i0).applyMatrix4(mesh.matrixWorld);
      V1.fromBufferAttribute(pos, i1).applyMatrix4(mesh.matrixWorld);
      V2.fromBufferAttribute(pos, i2).applyMatrix4(mesh.matrixWorld);
      C.copy(V0).add(V1).add(V2).multiplyScalar(1 / 3);
      if (C.x < X0 || C.x > X1 || C.z < Z0 || C.z > Z1 || C.y < Y0 || C.y >= Y1) continue;
      const r = rows[Math.floor((C.y - Y0) / ST)];
      if (!r) continue;
      r.n++;
      for (const p of [V0, V1, V2]) {
        if (p.x < r.xmin) r.xmin = p.x; if (p.x > r.xmax) r.xmax = p.x;
        if (p.z < r.zmin) r.zmin = p.z; if (p.z > r.zmax) r.zmax = p.z;
      }
    }
    return rows.filter(r => r.n > 0).map(r => ({
      y: r.y, n: r.n,
      x: [+r.xmin.toFixed(3), +r.xmax.toFixed(3)], z: [+r.zmin.toFixed(3), +r.zmax.toFixed(3)]
    }));
  });
  for (const r of out) console.log(String(r.y).padEnd(7), String(r.n).padStart(5), ' x', r.x[0], '~', r.x[1], '  z', r.z[0], '~', r.z[1]);
  await b.close(); server.close();
})();
