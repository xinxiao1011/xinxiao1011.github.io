const puppeteer = require('puppeteer-core');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = process.cwd(); const PORT = 9740;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm', '.json': 'application/json', '.png': 'image/png' };
const srv = http.createServer((q, r) => { let u = decodeURIComponent(q.url.split('?')[0]); if (u === '/') u = '/index.html';
  fs.readFile(path.join(ROOT, u), (e, d) => { if (e) { r.writeHead(404); return r.end('nf'); } r.writeHead(200, { 'Content-Type': MIME[path.extname(u)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); r.end(d); }); });
(async () => {
  await new Promise(r => srv.listen(PORT, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new',
    args: ['--no-sandbox', '--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'], protocolTimeout: 600000 });
  const pg = await b.newPage();
  await pg.setViewport({ width: 900, height: 700 });
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 1500));
  const out = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE;
    v.scene.updateMatrixWorld(true);
    let src = null;
    v.scene.traverse(o => { if (o.isMesh && /结构铝/.test(o.name || '')) src = o; });
    const g = src.geometry, pos = g.attributes.position, idx = g.index, nt = idx.count / 3;
    const ROI = { x: [0.96, 1.25], y: [2.54, 2.86], z: [0.66, 0.86] };
    const inR = (p) => p.x > ROI.x[0] && p.x < ROI.x[1] && p.y > ROI.y[0] && p.y < ROI.y[1] && p.z > ROI.z[0] && p.z < ROI.z[1];
    const A = new T.Vector3(), B = new T.Vector3(), C = new T.Vector3();
    const rows = [];
    /* y 每 20 mm 一层，打 x-z 占用图（5 mm 格） */
    const layers = [];
    for (let y0 = 2.54; y0 < 2.86; y0 += 0.02) layers.push(y0);
    const step = 0.005;
    const maps = layers.map(() => new Set());
    for (let t = 0; t < nt; t++) {
      A.fromBufferAttribute(pos, idx.getX(t * 3)); B.fromBufferAttribute(pos, idx.getX(t * 3 + 1)); C.fromBufferAttribute(pos, idx.getX(t * 3 + 2));
      if (!(inR(A) && inR(B) && inR(C))) continue;
      for (const p of [A, B, C, A.clone().add(B).multiplyScalar(0.5), B.clone().add(C).multiplyScalar(0.5), C.clone().add(A).multiplyScalar(0.5)]) {
        const li = Math.floor((p.y - 2.54) / 0.02);
        if (li < 0 || li >= maps.length) continue;
        maps[li].add(`${Math.round(p.x / step)},${Math.round(p.z / step)}`);
      }
    }
    const out = [];
    maps.forEach((s, li) => {
      const lines = [`y ${(2.54 + li * 0.02).toFixed(2)}  (x 0.96→1.25 横向, z 0.66→0.86 纵向)`];
      for (let z = 0.86 - 0.005; z > 0.66; z -= 0.005) {
        let line = '';
        for (let x = 0.96; x < 1.25; x += 0.005) line += s.has(`${Math.round(x / step)},${Math.round(z / step)}`) ? '#' : '.';
        lines.push(line);
      }
      out.push(lines.join('\n'));
    });
    return out;
  });
  out.forEach((o, i) => { if (i % 4 === 0) console.log(o); });
  await b.close(); srv.close();
})();
