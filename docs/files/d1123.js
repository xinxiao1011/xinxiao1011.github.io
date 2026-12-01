// 定位两只夹爪（腕部补_夹爪_* 与下料机械手白色夹爪）的世界包围盒
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
(async () => {
  await new Promise(r => server.listen(9133, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 900 });
  await pg.goto('http://127.0.0.1:9133/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  const out = await pg.evaluate(async () => {
    const THREE = await import('/lib/three.module.min.js');
    const v = window.__twin;
    v.setAutoRotate(false);
    v.scene.updateMatrixWorld(true);
    const box = (o) => { const bb = new THREE.Box3().setFromObject(o); const c = bb.getCenter(new THREE.Vector3()); const s = bb.getSize(new THREE.Vector3()); return { c: [c.x, c.y, c.z].map(n => +n.toFixed(4)), s: [s.x, s.y, s.z].map(n => +n.toFixed(4)) }; };
    const res = { wrist: [], unload: [], matched: [] };
    v.root.traverse(o => { if (o.isMesh && /^补_夹爪/.test(o.name)) res.wrist.push({ n: o.name, vis: o.visible, ...box(o) }); });
    if (v.unloadArm) {
      v.unloadArm.group.traverse(o => { if (o.isMesh) res.unload.push({ n: o.name, vis: o.visible, ...box(o) }); });
      res.unloadGroup = box(v.unloadArm.group);
    }
    // 合批后真正渲染的 mesh（BATCH_*）里带「夹爪」中文名的
    for (const m of v.meshes) {
      if (/夹爪/.test(m.userData.cn || '') || /夹爪/.test(m.name || '')) res.matched.push({ n: m.name, cn: m.userData.cn || '', ...box(m) });
    }
    res.count = v.meshes.length;
    return res;
  });
  console.log(JSON.stringify(out, null, 1));
  await b.close(); server.close();
})();
