// 只显示指定名字的 mesh 并取景：node solo.js OUT.png "n1|n2|n3" cx cy cz d [up]
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
const [OUT, PAT, CX, CY, CZ, D, UP] = [process.argv[2], process.argv[3], ...process.argv.slice(4, 10).map(Number)];
(async () => {
  await new Promise(r => server.listen(9145, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1000, height: 900 });
  await pg.goto('http://127.0.0.1:9145/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  const info = await pg.evaluate(async (PAT, CX, CY, CZ, D, UP) => {
    const THREE = await import('/lib/three.module.min.js');
    const v = window.__twin; v.setAutoRotate(false);
    v.labelLayer.style.display = 'none';
    document.querySelectorAll('.overlay').forEach(e => e.remove());
    const re = new RegExp(PAT);
    const shown = [];
    v.scene.traverse(o => {
      if (!o.isMesh) return;
      const keep = re.test(o.name);
      o.visible = keep;
      if (keep) shown.push(o.name);
    });
    // 合批 mesh（BATCH_*）必须一起显示，否则看到的只是原始隐藏网格
    for (const bt of v.batches) bt.visible = false;
    v.controls.minDistance = 0.001; v.controls.maxDistance = 1e4;
    v.camera.fov = 22; v.camera.updateProjectionMatrix();
    v.camera.position.set(CX + D * 0.30, CY + D * UP, CZ - D * 0.95);
    v.controls.target.set(CX, CY, CZ);
    v.camera.updateMatrixWorld(true); v.controls.update();
    return shown;
  }, PAT, CX, CY, CZ, D, UP);
  await new Promise(r => setTimeout(r, 500));
  const r = await pg.evaluate(() => { const r = window.__twin.renderer.domElement.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)]; });
  await pg.screenshot({ path: path.join(ROOT, OUT), clip: { x: r[0], y: r[1], width: r[2], height: r[3] } });
  console.log(JSON.stringify(info));
  await b.close(); server.close();
})();
