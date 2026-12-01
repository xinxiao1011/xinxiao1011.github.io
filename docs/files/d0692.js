// 把 工作台_工装01 按三角面共边关系切成连通件，输出各件包围盒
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
  await new Promise(r => server.listen(9316, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
  pg.on('pageerror', e => console.log('[pageerror] ' + e.message));
  await pg.goto('http://127.0.0.1:9316/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 150000 });

  const out = await pg.evaluate(() => {
    const THREE = window.__THREE, tw = window.__twin;
    const res = [];
    const names = (window.__GRIP_NAMES) || ['工作台_工装01'];
    for (const nm of names) {
      const mesh = tw.scene.getObjectByName(nm);
      if (!mesh) { res.push({ nm, error: 'missing' }); continue; }
      const g = mesh.geometry, pos = g.attributes.position, idx = g.index;
      const nTri = (idx ? idx.count : pos.count) / 3;
      const mw = mesh.matrixWorld;
      const P = new Float64Array(pos.count * 3);
      const v = new THREE.Vector3();
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i).applyMatrix4(mw);
        P[i * 3] = v.x; P[i * 3 + 1] = v.y; P[i * 3 + 2] = v.z;
      }
      // 焊接：按 0.05 mm 量化
      const keyOf = (i) => Math.round(P[i * 3] * 20000) + ',' + Math.round(P[i * 3 + 1] * 20000) + ',' + Math.round(P[i * 3 + 2] * 20000);
      const map = new Map(); const rep = new Int32Array(pos.count);
      for (let i = 0; i < pos.count; i++) { const k = keyOf(i); let r = map.get(k); if (r === undefined) { r = i; map.set(k, r); } rep[i] = r; }
      const par = new Map();
      const find = x => { let r = x; while (par.get(r) !== undefined && par.get(r) !== r) r = par.get(r); while (par.get(x) !== undefined && par.get(x) !== x) { const nx = par.get(x); par.set(x, r); x = nx; } return r; };
      const uni = (a, c) => { a = find(a); c = find(c); if (a !== c) par.set(a, c); };
      const tri = new Int32Array(nTri * 3);
      for (let t = 0; t < nTri; t++) {
        const i0 = idx ? idx.getX(t * 3) : t * 3, i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1, i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
        tri[t * 3] = rep[i0]; tri[t * 3 + 1] = rep[i1]; tri[t * 3 + 2] = rep[i2];
      }
      const edge = new Map();
      const ek = (a, c) => a < c ? a + '_' + c : c + '_' + a;
      for (let t = 0; t < nTri; t++) {
        for (let k = 0; k < 3; k++) {
          const a = tri[t * 3 + k], c = tri[t * 3 + (k + 1) % 3];
          const kk = ek(a, c);
          const o = edge.get(kk);
          if (o === undefined) edge.set(kk, t); else uni(o, t);
        }
      }
      const groups = new Map();
      for (let t = 0; t < nTri; t++) {
        const r = find(t);
        let g2 = groups.get(r);
        if (!g2) { g2 = { n: 0, min: [1e9, 1e9, 1e9], max: [-1e9, -1e9, -1e9] }; groups.set(r, g2); }
        g2.n++;
        for (let k = 0; k < 3; k++) {
          const vi = tri[t * 3 + k];
          for (let q = 0; q < 3; q++) { const val = P[vi * 3 + q]; if (val < g2.min[q]) g2.min[q] = val; if (val > g2.max[q]) g2.max[q] = val; }
        }
      }
      res.push({ nm, tris: nTri, parts: [...groups.values()].sort((x, y) => y.n - x.n).map(g2 => ({
        tris: g2.n, min: g2.min.map(v2 => +v2.toFixed(3)), max: g2.max.map(v2 => +v2.toFixed(3)),
        size: g2.max.map((val, q) => +(val - g2.min[q]).toFixed(3))
      })) });
    }
    return res;
  });
  for (const r of out) {
    if (r.error) { console.log(r.nm, r.error); continue; }
    console.log('\n### ' + r.nm + '  面 ' + r.tris + '  连通件 ' + r.parts.length);
    for (const p of r.parts.slice(0, 40)) console.log('  tris=' + String(p.tris).padStart(6), 'size=' + JSON.stringify(p.size), 'min=' + JSON.stringify(p.min), 'max=' + JSON.stringify(p.max));
  }
  await b.close(); server.close();
})();
