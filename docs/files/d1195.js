// 过孔心的径向剖面：node probe_ring.js CX CZ [STEP_MM] [RMAX_MM]
// 输出 r(mm) → y(mm 绝对值)，用来量孔口半径、孔深、凸台外径、倒角
const puppeteer = require('puppeteer-core'), http = require('http'), fs = require('fs'), path = require('path');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d);
  });
});
const CX = Number(process.argv[2] || -0.684);
const CZ = Number(process.argv[3] || 0.867);
const STEP = Number(process.argv[4] || 1);   // 真实毫米
const RMAX = Number(process.argv[5] || 40);
(async () => {
  await new Promise(r => server.listen(9281, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 800, height: 600 });
  await pg.goto('http://127.0.0.1:9281/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 600));
  const res = await pg.evaluate(async (CX, CZ, STEP, RMAX) => {
    const THREE = await import('/lib/three.module.min.js');
    const v = window.__twin;
    if (v.dispenseValve) v.dispenseValve.group.visible = false;
    const MM = 0.00238555;                                   // 1 真实 mm → 场景单位（用 v.normalizeScale 校准）
    const mm = s => s / v.normalizeScale;
    const rc = new THREE.Raycaster();
    const pick = h => !/^回旋式点胶阀/.test(h.object.name);
    const probe = (x, z) => {
      rc.set(new THREE.Vector3(x, 2.6, z), new THREE.Vector3(0, -1, 0));
      const hits = rc.intersectObjects(v.meshes, false).filter(pick);
      return hits.length ? { y: hits[0].point.y, name: hits[0].object.name } : null;
    };
    const out = [];
    for (let r = 0; r <= RMAX; r += STEP) {
      const row = { r, dirs: {} };
      for (const [k, dx, dz] of [['+x', 1, 0], ['-x', -1, 0], ['+z', 0, 1], ['-z', 0, -1]]) {
        const x = CX + dx * r * MM, z = CZ + dz * r * MM;
        const p = probe(x, z);
        row.dirs[k] = p ? { y: +p.y.toFixed(4), n: p.name } : null;
      }
      out.push(row);
    }
    return { out, table: 2.12, names: [...new Set(out.flatMap(o => Object.values(o.dirs).filter(Boolean).map(d => d.n)))] };
  }, CX, CZ, STEP, RMAX);
  console.log('r(mm)  +x(y/部件)                -x                      +z                      -z');
  for (const row of res.out) {
    const f = d => d ? `${d.y.toFixed(3)} ${d.n}`.padEnd(23) : '--'.padEnd(23);
    console.log(String(row.r).padStart(4) + '  ' + f(row.dirs['+x']) + f(row.dirs['-x']) + f(row.dirs['+z']) + f(row.dirs['-z']));
  }
  console.log('NAMEZ: ' + res.names.join(' | '));
  await b.close(); server.close();
})();
