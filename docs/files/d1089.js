// 工装01 / 点胶阀 各件世界包围盒
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
(async () => {
  await new Promise(r => server.listen(9155, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 900 });
  await pg.goto('http://127.0.0.1:9155/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  const out = await pg.evaluate(async () => {
    const THREE = await import('/lib/three.module.min.js');
    const v = window.__twin; v.scene.updateMatrixWorld(true);
    const mm = 1 / 0.00238555;
    const dump = (o) => {
      const bb = new THREE.Box3().setFromObject(o), c = bb.getCenter(new THREE.Vector3()), s = bb.getSize(new THREE.Vector3());
      return { n: o.name, c: [c.x, c.y, c.z].map(x => +x.toFixed(3)), min: [bb.min.x, bb.min.y, bb.min.z].map(x => +x.toFixed(3)), max: [bb.max.x, bb.max.y, bb.max.z].map(x => +x.toFixed(3)), mm: [s.x * mm, s.y * mm, s.z * mm].map(x => +x.toFixed(0)) };
    };
    const rows = [];
    for (const m of v.meshes) {
      if (/工装01|点胶阀|阀|吸盘|吸嘴/.test(m.name) || /阀|吸/.test(m.userData.cn || '')) rows.push({ ...dump(m), cn: m.userData.cn || '', vis: m.visible });
    }
    const valve = v.dispenseValve && v.dispenseValve.group ? v.dispenseValve.group.children.map(dump) : [];
    return { rows, valve };
  });
  console.log('== name hit ==');
  for (const r of out.rows) console.log(r.n, 'cn=' + r.cn, 'c=' + r.c.join(','), 'y ' + r.min[1] + '~' + r.max[1], 'mm=' + r.mm.join('×'), 'vis=' + r.vis);
  console.log('== dispenseValve children ==');
  for (const r of out.valve) console.log(r.n, 'c=' + r.c.join(','), 'y ' + r.min[1] + '~' + r.max[1], 'mm=' + r.mm.join('×'));
  await b.close(); server.close();
})();
