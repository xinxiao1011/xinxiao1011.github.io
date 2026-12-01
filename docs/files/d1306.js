const puppeteer = require('puppeteer-core');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = process.cwd(); const PORT = 9721;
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

    const R = new T.Box3(new T.Vector3(0.88, 2.42, 0.58), new T.Vector3(1.28, 2.82, 0.96));
    const cands = [];
    v.scene.traverse(o => {
      if (!o.isMesh || !o.visible) return;
      const bb = new T.Box3().setFromObject(o);
      if (!bb.intersectsBox(R)) return;
      cands.push({ o, bb });
    });
    const list = cands.map(c => ({ name: c.o.name, cn: c.o.userData.cn || '', isBatch: !!c.o.userData.isBatch, tris: c.o.geometry.index ? c.o.geometry.index.count / 3 : c.o.geometry.attributes.position.count / 3,
      min: c.bb.min.toArray().map(x => +x.toFixed(3)), max: c.bb.max.toArray().map(x => +x.toFixed(3)) }));

    /* 在几个采样点上打 6 向射线，看这些候选件里谁包住了采样点 */
    const ray = new T.Raycaster();
    const probes = [[1.03, 2.66, 0.76], [1.00, 2.70, 0.76], [1.06, 2.62, 0.72], [0.99, 2.60, 0.78]];
    const wrap = probes.map(p => {
      const v3 = new T.Vector3(...p);
      const insideOf = [];
      for (const c of cands) {
        let votes = 0;
        for (const d of [[1, 0, 0], [0, 1, 0], [0, 0, 1]]) {
          ray.set(v3, new T.Vector3(...d)); ray.far = 3;
          const hs = ray.intersectObject(c.o, false);
          if (hs.length % 2 === 1) votes++;
        }
        if (votes >= 2) insideOf.push(c.o.name);
      }
      return { p, insideOf };
    });
    return { list, wrap };
  });
  console.log('候选件（AABB 与那一小团相交）：');
  out.list.forEach(r => console.log(`  ${r.name} | ${r.cn}${r.isBatch ? ' [BATCH]' : ''} | ${r.tris} tri | ${JSON.stringify(r.min)} ~ ${JSON.stringify(r.max)}`));
  console.log('\n采样点被谁包住：');
  out.wrap.forEach(w => console.log(`  ${JSON.stringify(w.p)} → ${JSON.stringify(w.insideOf)}`));
  await b.close(); srv.close();
})();
