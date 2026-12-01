/**
 * 第 136 轮：把 BATCH_新_深灰件（+ 邻近可见件）在固定台区域的三角面栅格化成高度场。
 * 输出：3 mm 网格的顶面高度 ASCII 图 + 各平台层的高度/范围统计 + 盒子实际尺寸/现状位置。
 */
const puppeteer = require('puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = process.cwd();
const PORT = 9547;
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
  await pg.setViewport({ width: 1600, height: 1000, deviceScaleFactor: 1 });
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 3500));

  const res = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE;
    const vis = o => { let p = o; while (p) { if (!p.visible) return false; p = p.parent; } return true; };
    // 区域
    const X0 = 0.22, X1 = 0.62, Z0 = -0.24, Z1 = 0.48, S = 0.003;
    const nx = Math.round((X1 - X0) / S), nz = Math.round((Z1 - Z0) / S);
    const H = new Float32Array(nx * nz).fill(-9e9);
    const meshes = [];
    v.scene.traverse(t => { if (t.isMesh && vis(t)) {
      const bb = new T.Box3().setFromObject(t);
      if (bb.max.y > 1.95 && bb.min.x < X1 && bb.max.x > X0 && bb.min.z < Z1 && bb.max.z > Z0) meshes.push(t);
    }});
    let triTot = 0, triUsed = 0;
    for (const m of meshes) {
      const g = m.geometry;
      const pos = g.attributes.position;
      const idx = g.index;
      const mw = m.matrixWorld;
      const a = new T.Vector3(), b2 = new T.Vector3(), c = new T.Vector3();
      const n = idx ? idx.count : pos.count;
      triTot += n / 3;
      for (let i = 0; i < n; i += 3) {
        const i0 = idx ? idx.getX(i) : i, i1 = idx ? idx.getX(i + 1) : i + 1, i2 = idx ? idx.getX(i + 2) : i + 2;
        a.fromBufferAttribute(pos, i0).applyMatrix4(mw);
        b2.fromBufferAttribute(pos, i1).applyMatrix4(mw);
        c.fromBufferAttribute(pos, i2).applyMatrix4(mw);
        // 只处理近似水平的三角面（法向 |ny| 大）
        const ux = b2.x - a.x, uy = b2.y - a.y, uz = b2.z - a.z;
        const vx = c.x - a.x, vy = c.y - a.y, vz = c.z - a.z;
        const nxv = uy * vz - uz * vy, nyv = uz * vx - ux * vz, nzv = ux * vy - uy * vx;
        const len = Math.hypot(nxv, nyv, nzv) || 1;
        if (Math.abs(nyv / len) < 0.7) continue;      // 跳过侧壁
        const ymax = Math.max(a.y, b2.y, c.y);
        if (ymax < 1.98) continue;
        triUsed++;
        const minx = Math.min(a.x, b2.x, c.x), maxx = Math.max(a.x, b2.x, c.x);
        const minz = Math.min(a.z, b2.z, c.z), maxz = Math.max(a.z, b2.z, c.z);
        const i0x = Math.max(0, Math.floor((minx - X0) / S)), i1x = Math.min(nx - 1, Math.ceil((maxx - X0) / S));
        const i0z = Math.max(0, Math.floor((minz - Z0) / S)), i1z = Math.min(nz - 1, Math.ceil((maxz - Z0) / S));
        // 平面方程：用三个点求 y(x,z) 近似（对水平面足够）
        const den = (b2.z - c.z) * (a.x - c.x) + (c.x - b2.x) * (a.z - c.z);
        if (Math.abs(den) < 1e-12) continue;
        for (let iz = i0z; iz <= i1z; iz++) {
          const z = Z0 + iz * S;
          for (let ix = i0x; ix <= i1x; ix++) {
            const x = X0 + ix * S;
            // 重心坐标
            const w0 = ((b2.z - c.z) * (x - c.x) + (c.x - b2.x) * (z - c.z)) / den;
            const w1 = ((c.z - a.z) * (x - c.x) + (a.x - c.x) * (z - c.z)) / den;
            const w2 = 1 - w0 - w1;
            if (w0 < -0.02 || w1 < -0.02 || w2 < -0.02) continue;
            const y = w0 * a.y + w1 * b2.y + w2 * c.y;
            const k = iz * nx + ix;
            if (y > H[k]) H[k] = y;
          }
        }
      }
    }
    // 高度直方图（0.5mm 分档）
    const hist = {};
    for (let i = 0; i < H.length; i++) {
      if (H[i] < -1e8) continue;
      const k = (Math.round(H[i] * 200) / 200).toFixed(3);
      hist[k] = (hist[k] || 0) + 1;
    }
    const top = Object.entries(hist).sort((a, b3) => b3[1] - a[1]).slice(0, 12);
    // 每层求 xz 范围
    const ranges = {};
    for (const [k] of top) {
      const y = +k;
      let mnx = 9, mxx = -9, mnz = 9, mxz = -9, cn = 0;
      for (let iz = 0; iz < nz; iz++) for (let ix = 0; ix < nx; ix++) {
        const h = H[iz * nx + ix];
        if (h > y - 0.0008 && h < y + 0.0008) {
          const x = X0 + ix * S, z = Z0 + iz * S;
          mnx = Math.min(mnx, x); mxx = Math.max(mxx, x);
          mnz = Math.min(mnz, z); mxz = Math.max(mxz, z); cn++;
        }
      }
      ranges[k] = { n: cn, x: [+mnx.toFixed(3), +mxx.toFixed(3)], z: [+mnz.toFixed(3), +mxz.toFixed(3)] };
    }
    // ASCII
    const chars = ' .:-=+*#%@';
    const lines = [];
    for (let iz = 0; iz < nz; iz += 2) {
      let line = String((Z0 + iz * S).toFixed(3)).padStart(7) + ' ';
      for (let ix = 0; ix < nx; ix += 2) {
        const h = H[iz * nx + ix];
        if (h < -1e8) { line += ' '; continue; }
        const q = Math.round((h - 1.99) / 0.006);
        line += chars[Math.max(0, Math.min(9, q))];
      }
      lines.push(line);
    }
    // 盒子现状
    const fa = v.flowAction;
    const bbBox = new T.Box3().setFromObject(fa.box);
    const bs = bbBox.getSize(new T.Vector3());
    return {
      triTot, triUsed, meshes: meshes.length, nx, nz,
      top, ranges, lines,
      box: {
        size: [bs.x, bs.y, bs.z].map(n2 => +n2.toFixed(4)),
        min: [bbBox.min.x, bbBox.min.y, bbBox.min.z].map(n2 => +n2.toFixed(4)),
        max: [bbBox.max.x, bbBox.max.y, bbBox.max.z].map(n2 => +n2.toFixed(4)),
        pos: [fa.box.position.x, fa.box.position.y, fa.box.position.z].map(n2 => +n2.toFixed(4)),
      },
    };
  });
  fs.writeFileSync('tools/qa/_scratch/round136/hmap2.txt', res.lines.join('\n'));
  console.log(JSON.stringify({ triTot: res.triTot, triUsed: res.triUsed, meshes: res.meshes, top: res.top, ranges: res.ranges, box: res.box }, null, 1));
  console.log(res.lines.join('\n'));
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
