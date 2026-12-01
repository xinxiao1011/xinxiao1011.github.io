// 列出场景中名字含指定关键字的 mesh，并给出世界 bb 与尺寸（mm）
// node list_parts.js 爪,夹
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/Desktop/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
const KEYS = (process.argv[2] || '爪,夹').split(',');
(async () => {
  await new Promise(r => server.listen(9138, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 800, height: 600 });
  await pg.goto('http://127.0.0.1:9138/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  const out = await pg.evaluate(async (KEYS) => {
    const THREE = await import('/lib/three.module.min.js');
    const v = window.__twin, seen = new Set(), rows = [];
    v.scene.traverse(o => {
      if (!o.isMesh || !o.name || seen.has(o.name)) return;
      if (!KEYS.some(k => o.name.includes(k))) return;
      seen.add(o.name);
      const bb = new THREE.Box3().setFromObject(o);
      if (bb.isEmpty()) return;
      const c = bb.getCenter(new THREE.Vector3()), s = bb.getSize(new THREE.Vector3());
      rows.push({ name: o.name, c: c.toArray().map(n => +n.toFixed(3)), s: s.toArray().map(n => +n.toFixed(3)), v: o.geometry.attributes.position.count });
    });
    rows.sort((a, p) => p.v - a.v);
    return rows;
  }, KEYS);
  out.forEach(r => console.log(`${r.name.padEnd(30)} c ${r.c.join(',')}  s ${r.s.join(',')}  v ${r.v}`));
  await b.close(); server.close();
})();
