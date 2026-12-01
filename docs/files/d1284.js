/**
 * 第 136 轮：细扫「右后定位角」——1.5 mm 栅格，精确给出两个定位块的内侧面坐标、
 * 方孔边界，从而算出盒子贴角时的精确落点。
 */
const puppeteer = require('puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = process.cwd();
const PORT = 9560;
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
  await new Promise(r => setTimeout(r, 3200));

  const res = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE;
    const vis = o => { let p = o; while (p) { if (!p.visible) return false; p = p.parent; } return true; };
    const X0 = 0.42, X1 = 0.60, Z0 = 0.24, Z1 = 0.46, S = 0.0015;
    const nx = Math.round((X1 - X0) / S), nz = Math.round((Z1 - Z0) / S);
    const H = new Float32Array(nx * nz).fill(-9e9);
    const meshes = [];
    v.scene.traverse(t => {
      if (!t.isMesh || !vis(t)) return;
      const bb = new T.Box3().setFromObject(t);
      if (bb.max.x < X0 || bb.min.x > X1 || bb.max.z < Z0 || bb.min.z > Z1) return;
      if (bb.max.y < 2.005) return;
      meshes.push(t);
    });
    const a = new T.Vector3(), b2 = new T.Vector3(), c = new T.Vector3();
    for (const m of meshes) {
      const pos = m.geometry.attributes.position, idx = m.geometry.index, mw = m.matrixWorld;
      const n = idx ? idx.count : pos.count;
      for (let i = 0; i < n; i += 3) {
        const i0 = idx ? idx.getX(i) : i, i1 = idx ? idx.getX(i + 1) : i + 1, i2 = idx ? idx.getX(i + 2) : i + 2;
        a.fromBufferAttribute(pos, i0).applyMatrix4(mw);
        b2.fromBufferAttribute(pos, i1).applyMatrix4(mw);
        c.fromBufferAttribute(pos, i2).applyMatrix4(mw);
        const ymax = Math.max(a.y, b2.y, c.y);
        if (ymax < 2.005) continue;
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
              if (w0 < -0.03 || w1 < -0.03 || w2 < -0.03) continue;
              y = w0 * a.y + w1 * b2.y + w2 * c.y;
            }
            const k = iz * nx + ix;
            if (y > H[k]) H[k] = y;
          }
        }
      }
    }
    // 输出：每 3 mm 一格的字符图 + 逐行列的「最高点」剖面，用来卡出块的内侧面
    const chars = ' .:-=+*#%@';
    const lines = [];
    for (let iz = 0; iz < nz; iz += 2) {
      let line = String((Z0 + iz * S).toFixed(3)).padStart(6) + ' ';
      for (let ix = 0; ix < nx; ix += 2) {
        const h = H[iz * nx + ix];
        if (h < -1e8) { line += '_'; continue; }
        const q = Math.round((h - 2.005) / 0.006);
        line += chars[Math.max(0, Math.min(9, q))];
      }
      lines.push(line);
    }
    // 找「高于 2.02」的格子的连通域，给出各块的四边
    const seen = new Uint8Array(nx * nz), comps = [];
    for (let iz = 0; iz < nz; iz++) for (let ix = 0; ix < nx; ix++) {
      const k = iz * nx + ix;
      if (seen[k] || H[k] < 2.020) continue;
      const st = [k]; seen[k] = 1;
      let cnt = 0, mnx = 9, mxx = -9, mnz = 9, mxz = -9, yTop = -9;
      while (st.length) {
        const q = st.pop(), qz = Math.floor(q / nx), qx = q % nx;
        cnt++; yTop = Math.max(yTop, H[q]);
        const X = X0 + qx * S, Z = Z0 + qz * S;
        mnx = Math.min(mnx, X); mxx = Math.max(mxx, X); mnz = Math.min(mnz, Z); mxz = Math.max(mxz, Z);
        for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nX = qx + dx, nZ = qz + dz;
          if (nX < 0 || nZ < 0 || nX >= nx || nZ >= nz) continue;
          const kk = nZ * nx + nX;
          if (!seen[kk] && H[kk] >= 2.020) { seen[kk] = 1; st.push(kk); }
        }
      }
      comps.push({
        n: cnt, area: +(cnt * S * S * 1e6).toFixed(0), yTop: +yTop.toFixed(4),
        x: [+mnx.toFixed(4), +mxx.toFixed(4)], z: [+mnz.toFixed(4), +mxz.toFixed(4)],
      });
    }
    comps.sort((p, q) => q.area - p.area);
    return { comps: comps.slice(0, 6), lines };
  });
  console.log(JSON.stringify(res.comps, null, 1));
  fs.writeFileSync('tools/qa/_scratch/round136/corner.txt', res.lines.join('\n'));
  console.log(res.lines.join('\n'));
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
