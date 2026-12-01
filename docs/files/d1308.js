/* 第 142 轮 · 探针 J：(y,z) 平面 10mm 网格上的「腕部最外 x」vs「摄像头最内 x」→ 打印接触图 */
const puppeteer = require('puppeteer-core');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = process.cwd(); const PORT = 9723;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm', '.json': 'application/json', '.png': 'image/png' };
const srv = http.createServer((q, r) => { let u = decodeURIComponent(q.url.split('?')[0]); if (u === '/') u = '/index.html';
  fs.readFile(path.join(ROOT, u), (e, d) => { if (e) { r.writeHead(404); return r.end('nf'); } r.writeHead(200, { 'Content-Type': MIME[path.extname(u)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); r.end(d); }); });
(async () => {
  await new Promise(r => srv.listen(PORT, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox', '--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
  const pg = await b.newPage();
  await pg.setViewport({ width: 900, height: 700 });
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 1800));
  const out = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, a = v.flowAction;
    const w = v.root.getObjectByName('IRB_J4_WRIST');
    const cam = v.root.getObjectByName('工作台_工装67');
    const collect = (mesh) => {
      const pos = mesh.geometry.attributes.position, arr = [];
      const t = new T.Vector3(); mesh.updateMatrixWorld(true);
      for (let i = 0; i < pos.count; i++) { t.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld); arr.push([t.x, t.y, t.z]); }
      return arr;
    };
    const frames = [1907, 2013, 2091];
    const res = {};
    a.trigger();
    let cur = 0;
    for (const f of frames) {
      for (let i = 0; i < f - cur; i++) a.update(1 / 60);
      cur = f; v.scene.updateMatrixWorld(true);
      const W = collect(w), C = collect(cam);
      const y0 = 2.44, y1 = 2.96, z0 = 0.60, z1 = 0.92, h = 0.02;
      const ny = Math.round((y1 - y0) / h), nz = Math.round((z1 - z0) / h);
      const wMax = new Float32Array(ny * nz).fill(-9), cMin = new Float32Array(ny * nz).fill(9);
      const put = (arr, grid, isMax) => {
        for (const p of arr) {
          const iy = Math.floor((p[1] - y0) / h), iz = Math.floor((p[2] - z0) / h);
          if (iy < 0 || iy >= ny || iz < 0 || iz >= nz) continue;
          const k = iy * nz + iz;
          if (isMax) { if (p[0] > grid[k]) grid[k] = p[0]; } else { if (p[0] < grid[k]) grid[k] = p[0]; }
        }
      };
      put(W, wMax, true); put(C, cMin, false);
      let worst = -9, wi = -1, wj = -1, n = 0;
      const rows = [];
      for (let iy = ny - 1; iy >= 0; iy--) {
        let line = '';
        for (let iz = 0; iz < nz; iz++) {
          const k = iy * nz + iz;
          const wm = wMax[k], cm = cMin[k];
          const ov = (wm > -8 && cm < 8) ? (wm - cm) : -9;
          if (ov > 0.0005) { n++; if (ov > worst) { worst = ov; wi = iy; wj = iz; } }
          line += (wm > -8 && cm < 8) ? (ov > 0.0005 ? '#' : (ov > -0.02 ? '+' : '.')) : (wm > -8 ? 'w' : (cm < 8 ? 'c' : ' '));
        }
        rows.push({ y: +(y0 + iy * h + h / 2).toFixed(2), line });
      }
      res[f] = { n, worst: +(worst * 1000).toFixed(1), at: wi >= 0 ? { y: +(y0 + wi * h + h / 2).toFixed(3), z: +(z0 + wj * h + h / 2).toFixed(3) } : null, rows };
    }
    return res;
  });
  for (const f of Object.keys(out)) {
    const r = out[f];
    console.log(`\n=== 帧 ${f}  重叠格 ${r.n}  最深 ${r.worst} mm @ y=${r.at && r.at.y} z=${r.at && r.at.z}`);
    console.log('   y\\z  ' + '0.60 → 0.92 (2cm/格)');
    r.rows.forEach(row => console.log(`  ${row.y.toFixed(2)}  ${row.line}`));
  }
  await b.close(); srv.close();
})();
