/**
 * 第 136 轮 q：把新盒位四周的地形按 1.5 mm 打成字符图，直接看「后壁那处 2.0339」到底是什么。
 * 图例（以台面 2.0100 为零点，单位 mm）：
 *   '.'  台面（|h−2.010| ≤ 1）
 *   'o'  低于台面（凹陷）
 *   '1'~'9'  高出 1~9 mm 起，按 mm 取整；'A'~'Z' 更高（A=10mm 递增）
 *   '_'  该格没有任何几何
 * 盒底覆盖的矩形用 [] 描边（印在四周，不覆盖地形）。
 */
const puppeteer = require('puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = process.cwd();
const PORT = 9573;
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

  const out = await pg.evaluate((CX, CZ, HALF, FLOOR) => {
    const v = window.__twin, T = window.__THREE;
    const vis = o => { let p = o; while (p) { if (!p.visible) return false; p = p.parent; } return true; };
    const X0 = 0.325, X1 = 0.480, Z0 = 0.235, Z1 = 0.400;
    const S = 0.0015;
    const nx = Math.round((X1 - X0) / S), nz = Math.round((Z1 - Z0) / S);
    const H = new Float32Array(nx * nz).fill(-9e9);

    const a = new T.Vector3(), b2 = new T.Vector3(), c = new T.Vector3();
    v.scene.traverse(m => {
      if (!m.isMesh || !vis(m)) return;
      const bb = new T.Box3().setFromObject(m);
      if (bb.max.x < X0 || bb.min.x > X1 || bb.max.z < Z0 || bb.min.z > Z1) return;
      if (bb.max.y < FLOOR - 0.05) return;
      const pos = m.geometry.attributes.position, idx = m.geometry.index, mw = m.matrixWorld;
      const n = idx ? idx.count : pos.count;
      for (let i = 0; i < n; i += 3) {
        const i0 = idx ? idx.getX(i) : i, i1 = idx ? idx.getX(i + 1) : i + 1, i2 = idx ? idx.getX(i + 2) : i + 2;
        a.fromBufferAttribute(pos, i0).applyMatrix4(mw);
        b2.fromBufferAttribute(pos, i1).applyMatrix4(mw);
        c.fromBufferAttribute(pos, i2).applyMatrix4(mw);
        const ymax = Math.max(a.y, b2.y, c.y);
        if (ymax < FLOOR - 0.05) continue;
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

    const bo = [];
    for (let iz = 0; iz < nz; iz++) {
      const z = Z0 + iz * S;
      let line = z.toFixed(3) + ' ';
      for (let ix = 0; ix < nx; ix++) {
        const x = X0 + ix * S;
        const h = H[iz * nx + ix];
        let ch;
        if (h < -1e8) ch = '_';
        else {
          const dmm = (h - FLOOR) * 1000;
          if (dmm < -1) ch = 'o';
          else if (dmm <= 1) ch = '.';
          else {
            const q = Math.round(dmm);
            ch = q < 10 ? String(q) : String.fromCharCode(55 + q);   // 10→'A'
          }
        }
        // 盒底矩形边界
        const inX = x >= CX - HALF - 0.0002 && x <= CX + HALF + 0.0002;
        const inZ = z >= CZ - HALF - 0.0002 && z <= CZ + HALF + 0.0002;
        const onX = Math.abs(Math.abs(x - CX) - HALF) < S * 0.75;
        const onZ = Math.abs(Math.abs(z - CZ) - HALF) < S * 0.75;
        if ((onX && inZ) || (onZ && inX)) ch = ch === '.' ? '|' : '#';
        line += ch;
      }
      bo.push(line);
    }
    // 表头：x 刻度
    let head = '      ';
    for (let ix = 0; ix < nx; ix++) head += (ix % 10 === 0) ? ((X0 + ix * S).toFixed(2).slice(1)) : ' ';
    return { lines: [head, ...bo], nx, nz };
  }, CX, CZ, HALF, FLOOR);

  console.log(out.lines.join('\n'));
  fs.writeFileSync('tools/qa/_scratch/round136/terrain136q.txt', out.lines.join('\n'));
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
