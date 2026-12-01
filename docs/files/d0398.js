// 把机械臂各件包围盒换算到所属 rig 的局部坐标，作为重建包络
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
(async () => {
  await new Promise(r => server.listen(9175, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 600, height: 480 });
  await pg.goto('http://127.0.0.1:9175/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 700));
  const out = await pg.evaluate(() => {
    const v = window.__twin;
    const L = [];
    const f = n => n.toFixed(3);
    const rigOf = m => { let p = m.parent; while (p) { if (/^RIG_J\d$/.test(p.name)) return p; p = p.parent; } return null; };
    const list = [];
    v.root.traverse(o => { if (o.isMesh && /机械臂|关节_|工作台_工装04/.test(o.name) && !/^BATCH/.test(o.name)) list.push(o); });
    for (const m of list) {
      if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
      const bb = m.geometry.boundingBox;
      const p = [];
      for (let i = 0; i < 8; i++) {
        const q = new m.position.constructor((i & 1) ? bb.max.x : bb.min.x, (i & 2) ? bb.max.y : bb.min.y, (i & 4) ? bb.max.z : bb.min.z);
        q.applyMatrix4(m.matrixWorld);
        p.push(q);
      }
      const rig = rigOf(m);
      if (rig) { rig.updateWorldMatrix(true, false); const inv = rig.matrixWorld.clone().invert(); p.forEach(q => q.applyMatrix4(inv)); }
      const mn = [0, 1, 2].map(a => Math.min(...p.map(q => q.getComponent(a))));
      const mx = [0, 1, 2].map(a => Math.max(...p.map(q => q.getComponent(a))));
      const sz = [0, 1, 2].map(a => mx[a] - mn[a]);
      L.push(`${(rig ? rig.name : 'WORLD').padEnd(6)} ${m.name.padEnd(18)} c=[${mn.map((x, i) => f((x + mx[i]) / 2)).join(',')}] s=[${sz.map(f).join(',')}]`);
    }
    return L.join('\n');
  });
  fs.writeFileSync(path.join(ROOT, '_checks/arm_local.txt'), out);
  console.log(out);
  await b.close(); server.close();
})();
