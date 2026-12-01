const puppeteer = require('puppeteer-core');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = process.cwd(); const PORT = 9722;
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
    const xBack = v.root.getObjectByName('IRB_J3_WRISTBACK');

    const collect = (mesh) => {
      const pos = mesh.geometry.attributes.position, arr = [];
      const t = new T.Vector3();
      mesh.updateMatrixWorld(true);
      for (let i = 0; i < pos.count; i++) { t.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld); arr.push([t.x, t.y, t.z]); }
      return arr;
    };

    a.trigger();
    for (let i = 0; i < 2013; i++) a.update(1 / 60);
    v.scene.updateMatrixWorld(true);

    const W = collect(w), C = collect(cam), B = collect(xBack);
    const rows = [];
    for (let y = 2.40; y < 3.06; y += 0.02) {
      const inBand = (arr) => arr.filter(p => p[1] >= y && p[1] < y + 0.02);
      const wb = inBand(W), cb = inBand(C), bb = inBand(B);
      /* 只看 z 0.60~0.95 这一带（摄像头所在 z） */
      const wf = wb.filter(p => p[2] > 0.58 && p[2] < 0.96);
      const cf = cb.filter(p => p[2] > 0.58 && p[2] < 0.96);
      rows.push({
        y: +y.toFixed(2),
        wMaxX: wf.length ? +Math.max(...wf.map(p => p[0])).toFixed(3) : null,
        wN: wf.length,
        camMinX: cf.length ? +Math.min(...cf.map(p => p[0])).toFixed(3) : null,
        bMaxX: bb.length ? +Math.max(...bb.map(p => p[0])).toFixed(3) : null,
        bMinX: bb.length ? +Math.min(...bb.map(p => p[0])).toFixed(3) : null,
      });
    }
    return rows;
  });
  console.log(' y      腕部maxX  腕部点数  摄像头minX   腕后段X范围');
  out.forEach(r => console.log(` ${r.y.toFixed(2)}   ${String(r.wMaxX).padStart(6)}   ${String(r.wN).padStart(5)}     ${String(r.camMinX).padStart(6)}      ${r.bMinX}~${r.bMaxX}`));
  await b.close(); srv.close();
})();
