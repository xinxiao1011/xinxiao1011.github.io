// 列出某世界坐标点附近的零件（世界包围盒求交），用于给「夹爪停放位」找空地
// node near_park.js PX PY PZ R [YMIN]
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
const [PX, PY, PZ, R] = process.argv.slice(2, 6).map(Number);
const YMIN = parseFloat(process.argv[6] || '2.13');
(async () => {
  await new Promise(r => server.listen(9210, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
  await pg.goto('http://127.0.0.1:9210/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 700));
  const rows = await pg.evaluate(async (PX, PY, PZ, R, YMIN) => {
    const THREE = await import('/lib/three.module.min.js');
    const v = window.__twin, out = [];
    const q = new THREE.Box3(new THREE.Vector3(PX - R, PY, PZ - R), new THREE.Vector3(PX + R, PY + 0.4, PZ + R));
    for (const m of v.meshes) {
      if (!m.isMesh || !m.geometry) continue;
      if (m === v.flowAction.standIn) continue;
      const bb = new THREE.Box3().setFromObject(m);
      if (bb.isEmpty()) continue;
      if (bb.max.y < YMIN) continue;
      if (!bb.intersectsBox(q)) continue;
      out.push({
        n: m.name, min: bb.min.toArray().map(x => +x.toFixed(3)), max: bb.max.toArray().map(x => +x.toFixed(3)),
        s: bb.getSize(new THREE.Vector3()).toArray().map(x => +(x * 1000).toFixed(0)),
      });
    }
    return out.sort((a, b) => a.min[1] - b.min[1]);
  }, PX, PY, PZ, R, YMIN);
  for (const r of rows) console.log(r.n.padEnd(24), 'size=' + r.s.join('x').padEnd(16), 'y ' + r.min[1] + '~' + r.max[1], ' x ' + r.min[0] + '~' + r.max[0], ' z ' + r.min[2] + '~' + r.max[2]);
  await b.close(); server.close();
})();
