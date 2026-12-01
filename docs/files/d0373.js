// 找"带方坑的托板"：对薄板件在最高朝上表面上做栅格化 + 连通域分析，数出有几个封闭空坑。
// node analyze_pockets.js
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
(async () => {
  await new Promise(r => server.listen(9111, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
  await pg.goto('http://127.0.0.1:9111/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 600));
  const rows = await pg.evaluate(() => {
    const v = window.__twin, k = 1 / (v.normalizeScale || 1);
    const out = [];
    const meshes = [];
    v.root.traverse(o => { if (o.isMesh && o.geometry) meshes.push(o); });
    for (const m of meshes) {
      const g = m.geometry;
      const pos = g.attributes.position, nrm = g.attributes.normal, idx = g.index;
      if (!pos || !nrm) continue;
      const mw = m.matrixWorld;
      const e = mw.elements;
      const xf = (x, y, z) => [
        (e[0]*x + e[4]*y + e[8]*z + e[12]) * k,
        (e[1]*x + e[5]*y + e[9]*z + e[13]) * k,
        (e[2]*x + e[6]*y + e[10]*z + e[14]) * k
      ];
      const nf = (x, y, z) => {
        const a = e[0]*x + e[4]*y + e[8]*z, b2 = e[1]*x + e[5]*y + e[9]*z, c = e[2]*x + e[6]*y + e[10]*z;
        const L = Math.hypot(a, b2, c) || 1;
        return [a/L, b2/L, c/L];
      };
      const n = pos.count;
      // 收集朝上的三角面
      const ups = [];
      let maxY = -1e9, minY = 1e9, mnx = 1e9, mxx = -1e9, mnz = 1e9, mxz = -1e9;
      const triCount = idx ? idx.count / 3 : n / 3;
      for (let t = 0; t < triCount; t++) {
        const i0 = idx ? idx.getX(t*3) : t*3, i1 = idx ? idx.getX(t*3+1) : t*3+1, i2 = idx ? idx.getX(t*3+2) : t*3+2;
        const ny = nf(nrm.getX(i0), nrm.getY(i0), nrm.getZ(i0))[1];
        const p0 = xf(pos.getX(i0), pos.getY(i0), pos.getZ(i0));
        const p1 = xf(pos.getX(i1), pos.getY(i1), pos.getZ(i1));
        const p2 = xf(pos.getX(i2), pos.getY(i2), pos.getZ(i2));
        for (const p of [p0, p1, p2]) {
          if (p[1] > maxY) maxY = p[1];
          if (p[1] < minY) minY = p[1];
          if (p[0] < mnx) mnx = p[0];
          if (p[0] > mxx) mxx = p[0];
          if (p[2] < mnz) mnz = p[2];
          if (p[2] > mxz) mxz = p[2];
        }
        if (ny > 0.7) ups.push([p0, p1, p2]);
      }
      const h = maxY - minY, w = mxx - mnx, d = mxz - mnz;
      if (!ups.length) continue;
      if (h > 0.08 || w < 0.05 || d < 0.05 || w > 0.42 || d > 0.42) continue;   // 只要薄板
      // 顶层三角形
      const top = ups.filter(t => (t[0][1] + t[1][1] + t[2][1]) / 3 > maxY - 0.005);
      if (top.length < 6) continue;
      // 栅格化（4 mm）
      const cell = 0.004;
      const W = Math.max(2, Math.ceil(w / cell) + 1), D = Math.max(2, Math.ceil(d / cell) + 1);
      if (W * D > 200000) continue;
      const grid = new Uint8Array(W * D);
      const gx = x => Math.min(W - 1, Math.max(0, Math.floor((x - mnx) / cell)));
      const gz = z => Math.min(D - 1, Math.max(0, Math.floor((z - mnz) / cell)));
      for (const [a, b2, c] of top) {
        const x0 = Math.min(a[0], b2[0], c[0]), x1 = Math.max(a[0], b2[0], c[0]);
        const z0 = Math.min(a[2], b2[2], c[2]), z1 = Math.max(a[2], b2[2], c[2]);
        const i0 = gx(x0), i1 = gx(x1), j0 = gz(z0), j1 = gz(z1);
        const edge = (p, q, px, pz) => {
          const vx = q[0] - p[0], vz = q[2] - p[2];
          return (px - p[0]) * vz - (pz - p[2]) * vx;
        };
        for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
          if (grid[j * W + i]) continue;
          const px = mnx + (i + 0.5) * cell, pz = mnz + (j + 0.5) * cell;
          const d1 = edge(a, b2, px, pz), d2 = edge(b2, c, px, pz), d3 = edge(c, a, px, pz);
          const neg = (d1 < 0) || (d2 < 0) || (d3 < 0), pos = (d1 > 0) || (d2 > 0) || (d3 > 0);
          if (!(neg && pos)) grid[j * W + i] = 1;
        }
      }
      // 从边界泛洪，剩下的空格就是封闭坑
      const seen = new Uint8Array(W * D);
      const stack = [];
      for (let i = 0; i < W; i++) { stack.push([i, 0], [i, D - 1]); }
      for (let j = 0; j < D; j++) { stack.push([0, j], [W - 1, j]); }
      while (stack.length) {
        const [i, j] = stack.pop();
        if (i < 0 || j < 0 || i >= W || j >= D) continue;
        const id = j * W + i;
        if (seen[id] || grid[id]) continue;
        seen[id] = 1;
        stack.push([i+1,j], [i-1,j], [i,j+1], [i,j-1]);
      }
      // 统计封闭坑数量与面积
      const vis = new Uint8Array(W * D);
      let holes = 0, holeArea = [];
      for (let j = 0; j < D; j++) for (let i = 0; i < W; i++) {
        const id = j * W + i;
        if (grid[id] || seen[id] || vis[id]) continue;
        let cnt = 0; const st2 = [[i, j]];
        vis[id] = 1;
        while (st2.length) {
          const [a2, b3] = st2.pop(); cnt++;
          for (const [di, dj] of [[1,0],[-1,0],[0,1],[0,-1]]) {
            const ii = a2 + di, jj = b3 + dj;
            if (ii < 0 || jj < 0 || ii >= W || jj >= D) continue;
            const id2 = jj * W + ii;
            if (grid[id2] || seen[id2] || vis[id2]) continue;
            vis[id2] = 1; st2.push([ii, jj]);
          }
        }
        const area = cnt * cell * cell;
        if (area > 0.0008) { holes++; holeArea.push(+(area * 1e4).toFixed(1)); }  // cm²
      }
      if (holes >= 3) out.push({ n: m.name, w: +w.toFixed(3), h: +h.toFixed(3), d: +d.toFixed(3), y0: +minY.toFixed(3), holes, areas: holeArea.sort((x,y)=>y-x).slice(0,8), mat: m.material && m.material.name });
    }
    return out.sort((a, b) => b.holes - a.holes);
  });
  for (const r of rows) console.log(r.n.padEnd(20), 'holes=' + String(r.holes).padEnd(3), 'size=' + [r.w, r.h, r.d].join('x').padEnd(22), 'y0=' + r.y0, 'areas(cm2)=' + r.areas.join('/'), r.mat || '');
  console.log('合计', rows.length);
  await b.close(); server.close();
})();
