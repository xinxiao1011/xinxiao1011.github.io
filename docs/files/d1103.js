// 按名字正则找零件，打印世界包围盒；并列出其中心 R 半径内的所有零件（用于认清「夹具座」由哪几件组成）
// node probe_fixture.js 工装06 [R] [nameRegex]
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d);
  });
});
const PAT = process.argv[2] || '工装06';
const R = parseFloat(process.argv[3] || '0.35');
(async () => {
  await new Promise(r => server.listen(9213, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
  await pg.goto('http://127.0.0.1:9213/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 600));
  const res = await pg.evaluate(async (PAT, R) => {
    const THREE = await import('/lib/three.module.min.js');
    const v = window.__twin;
    const re = new RegExp(PAT);
    const rows = [];
    for (const m of v.meshes) {
      if (!m.isMesh || !m.geometry) continue;
      if (!re.test(m.name)) continue;
      const bb = new THREE.Box3().setFromObject(m);
      if (bb.isEmpty()) continue;
      rows.push({ n: m.name, min: bb.min.toArray(), max: bb.max.toArray(), c: bb.getCenter(new THREE.Vector3()).toArray() });
    }
    // 邻域
    let near = [];
    if (rows.length) {
      const c0 = new THREE.Vector3().fromArray(rows[0].c);
      const box = new THREE.Box3(c0.clone().subScalar(R), c0.clone().addScalar(R + 0.15));
      for (const m of v.meshes) {
        if (!m.isMesh || !m.geometry) continue;
        const bb = new THREE.Box3().setFromObject(m);
        if (bb.isEmpty() || !bb.intersectsBox(box)) continue;
        near.push({ n: m.name, min: bb.min.toArray(), max: bb.max.toArray() });
      }
    }
    const r3 = a => a.map(x => +x.toFixed(3));
    return {
      hits: rows.map(r => ({ n: r.n, min: r3(r.min), max: r3(r.max), c: r3(r.c) })),
      near: near.map(r => ({ n: r.n, min: r3(r.min), max: r3(r.max), sz: r3([r.max[0] - r.min[0], r.max[1] - r.min[1], r.max[2] - r.min[2]]) }))
        .sort((a, b) => a.min[1] - b.min[1]),
    };
  }, PAT, R);
  console.log('=== HIT ===');
  for (const h of res.hits) console.log(h.n.padEnd(22), 'min', JSON.stringify(h.min), 'max', JSON.stringify(h.max), 'c', JSON.stringify(h.c));
  console.log('=== NEAR (' + res.near.length + ') ===');
  for (const h of res.near) console.log(h.n.padEnd(22), 'sz', JSON.stringify(h.sz).padEnd(26), 'x', h.min[0], '~', h.max[0], ' y', h.min[1], '~', h.max[1], ' z', h.min[2], '~', h.max[2]);
  await b.close(); server.close();
})();
