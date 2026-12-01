// 探测「下料机械手」立柱所在位置（世界 ≈0.908, z≈2.177）附近的所有部件，
// 搞清原模型到底有哪几件、各自世界包围盒，以便删除 + 原位重建。
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => { let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html'; fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); }); });
(async () => {
  await new Promise(r => server.listen(9220, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1000, height: 800 });
  await pg.goto('http://127.0.0.1:9220/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 600));
  const out = await pg.evaluate(() => {
    const THREE = window.__THREE, v = window.__twin, L = [], f = n => (+n).toFixed(4);
    const REG = new THREE.Box3(new THREE.Vector3(0.55, 1.2, 1.7), new THREE.Vector3(1.35, 2.9, 2.7));
    const rows = [];
    v.root.updateMatrixWorld(true);
    v.root.traverse(o => {
      if (!o.isMesh || !o.geometry) return;
      const bb = new THREE.Box3().setFromObject(o);
      if (bb.isEmpty() || !bb.intersectsBox(REG)) return;
      const c = bb.getCenter(new THREE.Vector3());
      rows.push({ name: o.name, cx: c.x, cy: c.y, cz: c.z,
        x0: bb.min.x, x1: bb.max.x, y0: bb.min.y, y1: bb.max.y, z0: bb.min.z, z1: bb.max.z,
        parent: o.parent ? o.parent.name : '-' });
    });
    rows.sort((a, b) => a.y0 - b.y0);
    L.push('立柱区 mesh 数=' + rows.length);
    rows.forEach(r => L.push(`${r.name} | parent=${r.parent} | x[${f(r.x0)},${f(r.x1)}] y[${f(r.y0)},${f(r.y1)}] z[${f(r.z0)},${f(r.z1)}]`));
    const g = v.scene.getObjectByName('下料机械手');
    if (g) {
      const bb = new THREE.Box3().setFromObject(g);
      L.push('--- 现有程序化组 下料机械手 bbox x[' + f(bb.min.x) + ',' + f(bb.max.x) + '] y[' + f(bb.min.y) + ',' + f(bb.max.y) + '] z[' + f(bb.min.z) + ',' + f(bb.max.z) + ']');
      L.push('   children=' + g.children.map(c => c.name + '(' + c.geometry.attributes.position.count + 'v)').join(', '));
    }
    L.push('meshes 总数=' + v.meshes.length);
    return L.join('\n');
  });
  console.log(out);
  await b.close(); server.close();
})();
