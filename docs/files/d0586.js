const puppeteer = require('puppeteer-core');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = process.cwd(); const PORT = 9737;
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
    let o = null;
    v.scene.traverse(x => { if (x.isMesh && /结构铝/.test(x.name || '')) o = x; });
    const pos = o.geometry.attributes.position;
    const A = new T.Vector3();
    let n = 0, mn = [9,9,9], mx = [-9,-9,-9], samp = [];
    for (let i = 0; i < pos.count; i++) {
      A.fromBufferAttribute(pos, i);
      if (!(A.x > 1.0 && A.x < 1.25 && A.y > 2.5 && A.y < 2.9 && A.z > 0.65 && A.z < 0.9)) continue;
      n++;
      mn = [Math.min(mn[0],A.x), Math.min(mn[1],A.y), Math.min(mn[2],A.z)];
      mx = [Math.max(mx[0],A.x), Math.max(mx[1],A.y), Math.max(mx[2],A.z)];
      if (samp.length < 6) samp.push([+A.x.toFixed(3), +A.y.toFixed(3), +A.z.toFixed(3)]);
    }
    return { n, mn: mn.map(x=>+x.toFixed(3)), mx: mx.map(x=>+x.toFixed(3)), samp, hasIdx: !!o.geometry.index, cnt: pos.count };
  });
  console.log(JSON.stringify(out));
  await b.close(); srv.close();
})();
