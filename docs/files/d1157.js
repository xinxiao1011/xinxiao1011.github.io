const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
(async () => {
  await new Promise(r => server.listen(8998, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 900 });
  pg.on('console', m => { const t = m.text(); if (t.includes('Twin')) console.log('CONSOLE', t); });
  await pg.goto('http://127.0.0.1:8998/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 800));
  const out = await pg.evaluate(() => {
    const v = window.__twin;
    v.animActions.forEach(a => { a.paused = false; a.play(); });
    v.mixer.setTime(0);
    v.animActions.forEach(a => { a.paused = true; });
    v.scene.updateMatrixWorld(true);
    return new Promise(res => setTimeout(() => {
      const rows = (v.labels || []).map(L => {
        const r = L.el.getBoundingClientRect();
        const sr = v.stage.getBoundingClientRect();
        // 锚点
        const dot = L.dot.getBoundingClientRect();
        const bb = L.bb, mw = L.mesh.matrixWorld;
        const THREE_V = L.mesh.position.constructor; // Vector3
        let y0 = Infinity, x0 = Infinity, x1 = -Infinity;
        for (let i = 0; i < 8; i++) {
          const p = new THREE_V((i & 1) ? bb.max.x : bb.min.x, (i & 2) ? bb.max.y : bb.min.y, (i & 4) ? bb.max.z : bb.min.z);
          p.applyMatrix4(mw).project(v.camera);
          const sx = (p.x * .5 + .5) * v.stage.clientWidth, sy = (-p.y * .5 + .5) * v.stage.clientHeight;
          y0 = Math.min(y0, sy); x0 = Math.min(x0, sx); x1 = Math.max(x1, sx);
        }
        return {
          text: L.spec.text, node: L.spec.node,
          label: [Math.round(r.left - sr.left), Math.round(r.top - sr.top), Math.round(r.width), Math.round(r.height)],
          partTop: [Math.round(x0), Math.round(y0), Math.round(x1)],
          dot: [Math.round(dot.left - sr.left + 2), Math.round(dot.top - sr.top + 2)]
        };
      });
      res({ stage: [v.stage.clientWidth, v.stage.clientHeight], rows });
    }, 260));
  });
  console.log(JSON.stringify(out, null, 1));
  await b.close(); server.close();
})();
