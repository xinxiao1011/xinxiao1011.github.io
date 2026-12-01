// 列出腕部附近（J6 子树）所有网格的名字、世界包围盒尺寸、中心，找出法兰盘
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
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
  await pg.goto('http://127.0.0.1:9133/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  const out = await pg.evaluate(async () => {
    const THREE = await import('/lib/three.module.min.js');
    const v = window.__twin; v.root.updateMatrixWorld(true);
    const J6 = v.root.getObjectByName('RIG_J6');
    const names = [];
    // J6 子树
    if (J6) J6.traverse(o => { if (o.isMesh) names.push({ n: o.name, kind: 'J6' }); });
    // 全局兜底：名字里带法兰/腕/wrist/flange 的
    v.root.traverse(o => { if (o.isMesh && /法兰|腕|wrist|flange|盘|W6/i.test(o.name)) names.push({ n: o.name, kind: 'NAME' }); });
    const uniq = [...new Set(names.map(x => x.n + '|' + x.kind))];
    const rows = uniq.map(k => {
      const [n] = k.split('|');
      const o = v.root.getObjectByName(n);
      if (!o) return null;
      const bb = new THREE.Box3().setFromObject(o);
      const c = bb.getCenter(new THREE.Vector3()), sz = bb.getSize(new THREE.Vector3());
      return { name: n, kind: k.split('|')[1], vis: o.visible, parent: o.parent && o.parent.name,
        c: [c.x, c.y, c.z].map(x => +x.toFixed(3)), sz: [sz.x, sz.y, sz.z].map(x => +x.toFixed(4)),
        tris: o.geometry ? (o.geometry.index ? o.geometry.index.count / 3 : o.geometry.attributes.position.count / 3) : 0 };
    }).filter(Boolean);
    return { j6: J6 && J6.name, rows };
  });
  console.log(JSON.stringify(out, null, 1));
  await b.close(); server.close();
})();
