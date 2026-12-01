/**
 * 第 136 轮 p：新盒位净空体检。
 * 盒子外廓 109.76 见方，落在 (0.4050, 0.3180) 时覆盖
 *   x 0.35012~0.45988 / z 0.26301~0.37299，盒底 2.0100，盒体一直到 2.1269。
 * 所以「盒底那片矩形里，除了 2.010 台面之外**不许有任何高于 2.010 的几何**」——
 * 1 mm 栅格扫高度场，逐格比对，把任何 > 2.0105 的连通域报出来（那就是会顶到盒子的东西）。
 * 顺便报四周 12 mm 环带上的最近凸起，量出盒子到两个定位块的实际间隙。
 */
const puppeteer = require('puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = process.cwd();
const PORT = 9571;
const MIME = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css',
  '.glb': 'model/gltf-binary', '.wasm': 'application/wasm',
  '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml', '.hdr': 'application/octet-stream',
};
const srv = http.createServer((q, r) => {
  let u = decodeURIComponent(q.url.split('?')[0]);
  if (u === '/') u = '/index.html';
  fs.readFile(path.join(ROOT, u), (e, d) => {
    if (e) { r.writeHead(404); return r.end('nf'); }
    r.writeHead(200, { 'Content-Type': MIME[path.extname(u)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    r.end(d);
  });
});

const CX = 0.40500, CZ = 0.31800, HALF = 0.05488, FLOOR = 2.01000;

(async () => {
  await new Promise(r => srv.listen(PORT, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new',
    args: ['--no-sandbox', '--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'],
  });
  const pg = await b.newPage();
  await pg.setViewport({ width: 1200, height: 900, deviceScaleFactor: 1 });
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 3400));

  const res = await pg.evaluate((CX, CZ, HALF, FLOOR) => {
    const v = window.__twin, T = window.__THREE;
    const vis = o => { let p = o; while (p) { if (!p.visible) return false; p = p.parent; } return true; };
    const PAD = 0.012;                       // 外扩环带，用来看邻件
    const X0 = CX - HALF - PAD, X1 = CX + HALF + PAD;
    const Z0 = CZ - HALF - PAD, Z1 = CZ + HALF + PAD;
    const S = 0.001;                         // 1 mm
    const nx = Math.round((X1 - X0) / S), nz = Math.round((Z1 - Z0) / S);
    const H = new Float32Array(nx * nz).fill(-9e9);

    const meshes = [];
    v.scene.traverse(t => {
      if (!t.isMesh || !vis(t)) return;
      const bb = new T.Box3().setFromObject(t);
      if (bb.max.x < X0 || bb.min.x > X1 || bb.max.z < Z0 || bb.min.z > Z1) return;
      if (bb.max.y < FLOOR - 0.0400) return;
      meshes.push(t.name || '(anon)');
    });

    const a = new T.Vector3(), b2 = new T.Vector3(), c = new T.Vector3();
    v.scene.traverse(m => {
      if (!m.isMesh || !vis(m)) return;
      const bb = new T.Box3().setFromObject(m);
      if (bb.max.x < X0 || bb.min.x > X1 || bb.max.z < Z0 || bb.min.z > Z1) return;
      if (bb.max.y < FLOOR - 0.0400) return;
      const pos = m.geometry.attributes.position, idx = m.geometry.index, mw = m.matrixWorld;
      const n = idx ? idx.count : pos.count;
      for (let i = 0; i < n; i += 3) {
        const i0 = idx ? idx.getX(i) : i, i1 = idx ? idx.getX(i + 1) : i + 1, i2 = idx ? idx.getX(i + 2) : i + 2;
        a.fromBufferAttribute(pos, i0).applyMatrix4(mw);
        b2.fromBufferAttribute(pos, i1).applyMatrix4(mw);
        c.fromBufferAttribute(pos, i2).applyMatrix4(mw);
        const ymax = Math.max(a.y, b2.y, c.y);
        if (ymax < FLOOR - 0.0400) continue;
        const minx = Math.min(a.x, b2.x, c.x), maxx = Math.max(a.x, b2.x, c.x);
        const minz = Math.min(a.z, b2.z, c.z), maxz = Math.max(a.z, b2.z, c.z);
        if (maxx < X0 || minx > X1 || maxz < Z0 || minz > Z1) continue;
        const i0x = Math.max(0, Math.floor((minx - X0) / S)), i1x = Math.min(nx - 1, Math.ceil((maxx - X0) / S));
        const i0z = Math.max(0, Math.floor((minz - Z0) / S)), i1z = Math.min(nz - 1, Math.ceil((maxz - Z0) / S));
        const den = (b2.z - c.z) * (a.x - c.x) + (c.x - b2.x) * (a.z - c.z);
        const vert = Math.abs(den) < 1e-12;
        for (let iz = i0z; iz <= i1z; iz++) {
          const z = Z0 + iz * S;
          for (let ix = i0x; ix <= i1x; ix++) {
            const x = X0 + ix * S;
            let y;
            if (vert) y = ymax;
            else {
              const w0 = ((b2.z - c.z) * (x - c.x) + (c.x - b2.x) * (z - c.z)) / den;
              const w1 = ((c.z - a.z) * (x - c.x) + (a.x - c.x) * (z - c.z)) / den;
              const w2 = 1 - w0 - w1;
              if (w0 < -0.02 || w1 < -0.02 || w2 < -0.02) continue;
              y = w0 * a.y + w1 * b2.y + w2 * c.y;
            }
            const k = iz * nx + ix;
            if (y > H[k]) H[k] = y;
          }
        }
      }
    });

    /* 盒底覆盖区：内缩 0.2 mm，避免边界采样落到邻件上 */
    const inX0 = CX - HALF + 0.0002, inX1 = CX + HALF - 0.0002;
    const inZ0 = CZ - HALF + 0.0002, inZ1 = CZ + HALF - 0.0002;
    let nCell = 0, nEmpty = 0, nHigh = 0, maxY = -9, minY = 9;
    const hist = {};
    for (let iz = 0; iz < nz; iz++) {
      const z = Z0 + iz * S;
      if (z < inZ0 || z > inZ1) continue;
      for (let ix = 0; ix < nx; ix++) {
        const x = X0 + ix * S;
        if (x < inX0 || x > inX1) continue;
        nCell++;
        const h = H[iz * nx + ix];
        if (h < -1e8) { nEmpty++; continue; }
        if (h > FLOOR + 0.0005) nHigh++;
        maxY = Math.max(maxY, h); minY = Math.min(minY, h);
        const key = h.toFixed(4);
        hist[key] = (hist[key] || 0) + 1;
      }
    }

    /* 盒底矩形外 0.75 mm 处的四条边：看最近凸起离盒壁多远 */
    const ring = (fixed, from, to, axis, side) => {
      let best = null;
      for (let t = from; t <= to; t += S) {
        for (let d = 0; d <= 0.012; d += S) {
          const x = axis === 'x' ? fixed + side * d : t;
          const z = axis === 'x' ? t : fixed + side * d;
          const ix = Math.round((x - X0) / S), iz = Math.round((z - Z0) / S);
          if (ix < 0 || iz < 0 || ix >= nx || iz >= nz) continue;
          const h = H[iz * nx + ix];
          if (h > FLOOR + 0.0005) {
            if (!best || d < best.gap) best = { gap: +d.toFixed(4), at: [+x.toFixed(4), +z.toFixed(4)], y: +h.toFixed(4) };
            break;
          }
        }
      }
      return best;
    };
    const edges = {
      'x+ 右壁': ring(CX + HALF, CZ - HALF, CZ + HALF, 'x', +1),
      'x- 左壁': ring(CX - HALF, CZ - HALF, CZ + HALF, 'x', -1),
      'z+ 后壁': ring(CZ + HALF, CX - HALF, CX + HALF, 'z', +1),
      'z- 前壁': ring(CZ - HALF, CX - HALF, CX + HALF, 'z', -1),
    };

    return {
      footprint: { x: [+(CX - HALF).toFixed(5), +(CX + HALF).toFixed(5)], z: [+(CZ - HALF).toFixed(5), +(CZ + HALF).toFixed(5)] },
      cells: nCell, empty: nEmpty, above_floor: nHigh,
      yRange: [+minY.toFixed(4), +maxY.toFixed(4)],
      levels: Object.entries(hist).sort((p, q) => q[1] - p[1]).slice(0, 8),
      meshesNearby: meshes,
      edges,
    };
  }, CX, CZ, HALF, FLOOR);

  console.log(JSON.stringify(res, null, 1));
  fs.writeFileSync('tools/qa/_scratch/round136/clear136p.json', JSON.stringify(res, null, 1));
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
