// 列出 FLOW_TOOL 全部子网格：几何尺寸、世界 AABB、材质色、可见性
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    s.end(d);
  });
});
(async () => {
  await new Promise(r => server.listen(9238, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'],
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 800, height: 600 });
  pg.on('pageerror', e => console.log('[pageerror] ' + e.message));
  await pg.goto('http://127.0.0.1:9238/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 500));

  const out = await pg.evaluate(() => {
    const THREE = window.__THREE, v = window.__twin, fa = v.flowAction;
    const f = (x, n = 4) => (+x).toFixed(n);
    fa.setToolMounted(true);
    fa.setPose({ j1: 2.7667, j2: 0.2588, j3: 0.7470, j5: 0.5649 });
    fa.setGrip(1);
    const gp = fa.gripPoint();
    fa.box.visible = true;
    fa.box.position.copy(gp); fa.box.position.y -= 0.062;
    v.scene.updateMatrixWorld(true);

    const L = [];
    L.push('tool.visible=' + fa.tool.visible + '  scale=' + f(fa.tool.scale.x) + '  worldScale=' + f(fa.tool.getWorldScale(new THREE.Vector3()).x));
    L.push('jawWorld=' + JSON.stringify(fa.jawWorld) + ' padInner=' + fa.jawPadInner + ' toolGrip=' + fa.toolGrip);
    fa.tool.traverse(o => {
      if (!o.isMesh) return;
      const pr = o.geometry.parameters || {};
      const dim = pr.width ? `${Math.round(pr.width * 1000)}x${Math.round(pr.height * 1000)}x${Math.round(pr.depth * 1000)}` : '?';
      const bb = new THREE.Box3().setFromObject(o);
      const col = o.material && o.material.color ? '#' + o.material.color.getHexString() : '?';
      const op = o.material ? o.material.opacity : 1;
      L.push(`${(o.name || o.parent.name).padEnd(18)} [${dim.padEnd(12)}] vis=${o.visible} mat=${col} op=${op} ` +
        `x[${f(bb.min.x, 3)}, ${f(bb.max.x, 3)}] y[${f(bb.min.y, 3)}, ${f(bb.max.y, 3)}] z[${f(bb.min.z, 3)}, ${f(bb.max.z, 3)}]` +
        `  jawPos.x=${f(o.parent.position.x, 4)}`);
    });
    return L.join('\n');
  });
  console.log(out);
  await b.close(); server.close();
})();
