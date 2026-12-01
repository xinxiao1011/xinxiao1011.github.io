// 夹爪周边干涉排查：把世界包围盒换算成「下料机械手」局部毫米（原点=柱顶面中心）。
// node probe_gripzone.js
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/Desktop/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
(async () => {
  await new Promise(r => server.listen(9134, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
  await pg.goto('http://127.0.0.1:9134/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  const out = await pg.evaluate(async () => {
    const THREE = await import('/lib/three.module.min.js');
    const v = window.__twin, K = 0.00238555, COL = new THREE.Vector3(0.908, 2.435, 2.177);
    const mm = (p) => [ +((p.x - COL.x) / K).toFixed(1), +((p.y - COL.y) / K).toFixed(1), +((p.z - COL.z) / K).toFixed(1) ];
    const center = new THREE.Vector3(0.908 + 105 * K, 2.435 - 190 * K, 2.177 - 44 * K);
    const rows = [];
    const seen = new Set();
    v.scene.traverse(o => {
      if (!o.isMesh && !o.isGroup) return;
      if (!o.name || seen.has(o.name)) return;
      const bb = new THREE.Box3().setFromObject(o);
      if (bb.isEmpty()) return;
      const a0 = mm(bb.min), z0 = mm(bb.max);
      // 只看与「夹爪正下方窗口」有交叠的件：x 50~160、z -100~10、y -400~-60
      const ov = z0[0] > 50 && a0[0] < 160 && z0[2] > -100 && a0[2] < 10 && z0[1] > -400 && a0[1] < -60;
      if (!ov) return;
      seen.add(o.name);
      const a = mm(bb.min), z = mm(bb.max);
      rows.push({ name: o.name, x: [a[0], z[0]], y: [a[1], z[1]], z: [a[2], z[2]] });
    });
    rows.sort((p, q) => q.y[1] - p.y[1]);
    return rows;
  });
  out.forEach(r => console.log(`${r.name.padEnd(34)} x ${r.x[0]}~${r.x[1]}  y ${r.y[0]}~${r.y[1]}  z ${r.z[0]}~${r.z[1]}`));
  await b.close(); server.close();
})();
