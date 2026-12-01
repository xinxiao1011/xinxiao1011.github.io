// 夹爪区域占用图（ASCII）：XY 与 ZY 两个投影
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
  await new Promise(r => server.listen(9315, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
  pg.on('pageerror', e => console.log('[pageerror] ' + e.message));
  await pg.goto('http://127.0.0.1:9315/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 150000 });

  const out = await pg.evaluate(() => {
    const THREE = window.__THREE, tw = window.__twin;
    const names = ['工作台_工装01', 'BATCH_新_深灰件', 'BATCH_新_结构铝'];
    const V0 = new THREE.Vector3(), V1 = new THREE.Vector3(), V2 = new THREE.Vector3(), C = new THREE.Vector3();
    const pts = [];
    for (const nm of names) {
      const mesh = tw.scene.getObjectByName(nm);
      if (!mesh) continue;
      const g = mesh.geometry, pos = g.attributes.position, idx = g.index;
      const n = idx ? idx.count : pos.count;
      for (let i = 0; i < n; i += 3) {
        const i0 = idx ? idx.getX(i) : i, i1 = idx ? idx.getX(i + 1) : i + 1, i2 = idx ? idx.getX(i + 2) : i + 2;
        V0.fromBufferAttribute(pos, i0).applyMatrix4(mesh.matrixWorld);
        V1.fromBufferAttribute(pos, i1).applyMatrix4(mesh.matrixWorld);
        V2.fromBufferAttribute(pos, i2).applyMatrix4(mesh.matrixWorld);
        C.copy(V0).add(V1).add(V2).multiplyScalar(1 / 3);
        if (C.x < -0.34 || C.x > -0.05 || C.y < 1.68 || C.y > 2.11 || C.z < 0.74 || C.z > 1.16) continue;
        pts.push([C.x, C.y, C.z, nm]);
      }
    }
    return pts.map(p => [ +p[0].toFixed(4), +p[1].toFixed(4), +p[2].toFixed(4) ]);
  });
  fs.writeFileSync(path.join(ROOT, '_checks/grip_pts.json'), JSON.stringify(out));
  console.log('pts', out.length);

  const CELL = 0.003;
  function draw(ax, ay, x0, x1, y0, y1, title) {
    const W = Math.round((x1 - x0) / CELL), H = Math.round((y1 - y0) / CELL);
    const grid = Array.from({ length: H }, () => new Array(W).fill(' '));
    for (const p of out) {
      const u = Math.floor((p[ax] - x0) / CELL), v = Math.floor((p[ay] - y0) / CELL);
      if (u < 0 || v < 0 || u >= W || v >= H) continue;
      grid[v][u] = '#';
    }
    console.log('\n=== ' + title + '  (横 ' + ['x', 'y', 'z'][ax] + ' 竖 ' + ['x', 'y', 'z'][ay] + ')');
    // 竖轴从大到小
    for (let v = H - 1; v >= 0; v--) {
      let line = '';
      for (let u = 0; u < W; u++) line += grid[v][u];
      const yy = (y0 + v * CELL).toFixed(3);
      if (line.trim()) console.log(String(yy).padStart(6) + ' |' + line);
    }
    // 横轴刻度
    let ruler = '       ';
    for (let u = 0; u < W; u += 10) ruler += String((x0 + u * CELL).toFixed(2)).padEnd(10 * 1).slice(0, 10);
    console.log(ruler);
  }
  draw(0, 1, -0.32, -0.06, 1.70, 2.11, 'XY 投影（看 -Z 方向）');
  draw(2, 1, 0.74, 1.14, 1.70, 2.11, 'ZY 投影（看 -X 方向）');
  await b.close(); server.close();
})();
