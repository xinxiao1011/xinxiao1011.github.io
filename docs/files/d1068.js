// 找「圆盘/吸盘状」小件：sx≈sz、扁、直径 10~70mm
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
(async () => {
  await new Promise(r => server.listen(9142, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 900 });
  await pg.goto('http://127.0.0.1:9142/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  const out = await pg.evaluate(async () => {
    const THREE = await import('/lib/three.module.min.js');
    const v = window.__twin; v.scene.updateMatrixWorld(true);
    const res = [];
    for (const m of v.meshes) {
      if (!m.geometry) continue;
      const bb = new THREE.Box3().setFromObject(m);
      const s = bb.getSize(new THREE.Vector3()), c = bb.getCenter(new THREE.Vector3());
      const K = 1 / v.normalizeScale * 1000 / 2.386016545956327 * 2.386016545956327; // 场景→真实 mm 近似
      const mm = 1 / 0.00238555;
      const sx = s.x * mm, sy = s.y * mm, sz = s.z * mm;
      const dia = (sx + sz) / 2;
      const flat = dia / Math.max(sy, 1e-6);
      if (ecc(sx, sz) < 0.25 && dia > 6 && dia < 90 && flat > 2.2 && c.y > 1.2) res.push({ n: m.name, cn: m.userData.cn || '', c: [c.x, c.y, c.z].map(n => +n.toFixed(3)), mm: [sx, sy, sz].map(n => +n.toFixed(1)), flat: +flat.toFixed(1) });
    }
    function ecc(a, b) { return Math.abs(a - b) / Math.max(a, b); }
    return res.sort((p, q) => p.c[1] - q.c[1]).slice(0, 60);
  });
  console.log(JSON.stringify(out, null, 0).replace(/\},\{/g, '},\n{'));
  await b.close(); server.close();
})();
