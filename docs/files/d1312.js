const puppeteer = require('puppeteer-core');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = process.cwd(); const PORT = 9728;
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
    a.trigger();
    for (let i = 0; i < 2013; i++) a.update(1 / 60);
    v.scene.updateMatrixWorld(true);
    const R = new T.Box3(new T.Vector3(0.86, 2.40, 0.56), new T.Vector3(1.32, 2.96, 0.98));
    const rows = [];
    v.scene.traverse(o => {
      if (!o.isMesh || !o.visible) return;
      if (/^IRB_/.test(o.name)) return;
      const g = o.geometry, pos = g.attributes.position, idx = g.index, m = o.matrixWorld;
      const nt = idx ? idx.count / 3 : pos.count / 3;
      const A = new T.Vector3(), B = new T.Vector3(), C = new T.Vector3();
      let n = 0, mn = [9, 9, 9], mx = [-9, -9, -9];
      for (let t = 0; t < nt; t++) {
        const i0 = idx ? idx.getX(t * 3) : t * 3, i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1, i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
        A.fromBufferAttribute(pos, i0).applyMatrix4(m); B.fromBufferAttribute(pos, i1).applyMatrix4(m); C.fromBufferAttribute(pos, i2).applyMatrix4(m);
        if (R.containsPoint(A) || R.containsPoint(B) || R.containsPoint(C)) {
          n++;
          for (const p of [A, B, C]) { mn[0] = Math.min(mn[0], p.x); mn[1] = Math.min(mn[1], p.y); mn[2] = Math.min(mn[2], p.z); mx[0] = Math.max(mx[0], p.x); mx[1] = Math.max(mx[1], p.y); mx[2] = Math.max(mx[2], p.z); }
        }
      }
      if (n) rows.push({ name: o.name, cn: o.userData.cn || '', n, min: mn.map(x => +x.toFixed(3)), max: mx.map(x => +x.toFixed(3)) });
    });
    /* 工装67 原件是否可见 */
    const c67 = v.root.getObjectByName('工作台_工装67');
    return { rows, cam67: { visible: c67.visible, parent: c67.parent && c67.parent.name, type: c67.type } };
  });
  out.rows.forEach(r => console.log(`${r.name} | ${r.cn} | ${r.n} tri | ${JSON.stringify(r.min)} ~ ${JSON.stringify(r.max)}`));
  console.log('工装67:', JSON.stringify(out.cam67));
  await b.close(); srv.close();
})();
