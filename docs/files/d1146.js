// 夹爪包络体积干涉检测：在给定的局部毫米盒里撒点，向 6 个方向打短射线，
// 命中「非下料机械手」的件就记下来（合批件按 mesh 名报，能看出是铝型材还是深灰件）。
// 用法：node probe_hit.js x0 x1 y0 y1 z0 z1 [步长]
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/Desktop/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
const [x0, x1, y0, y1, z0, z1] = process.argv.slice(2, 8).map(Number);
const STEP = parseFloat(process.argv[8] || '12');
(async () => {
  await new Promise(r => server.listen(9135, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 800, height: 600 });
  await pg.goto('http://127.0.0.1:9135/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  const out = await pg.evaluate(async (x0, x1, y0, y1, z0, z1, STEP) => {
    const THREE = await import('/lib/three.module.min.js');
    const v = window.__twin, K = 0.00238555, COL = new THREE.Vector3(0.908, 2.435, 2.177);
    const W = (x, y, z) => new THREE.Vector3(COL.x + x * K, COL.y + y * K, COL.z + z * K);
    const L = (p) => [ +((p.x - COL.x) / K).toFixed(1), +((p.y - COL.y) / K).toFixed(1), +((p.z - COL.z) / K).toFixed(1) ];
    // 合批后原件 visible=false，raycaster 会跳过；这里先把候选对象临时打开
    const targets = [];
    v.scene.traverse(o => { if (o.isMesh) targets.push(o); });
    const ray = new THREE.Raycaster();
    const dirs = [[0, 0, 1], [0, 0, -1], [1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0]];
    const hits = new Map();
    for (let x = x0; x <= x1; x += STEP) for (let y = y0; y <= y1; y += STEP) for (let z = z0; z <= z1; z += STEP) {
      const p = W(x, y, z);
      for (const d of dirs) {
        ray.set(p, new THREE.Vector3(...d));
        ray.far = 3 * K;
        const hit = ray.intersectObjects(targets, false)[0];
        if (!hit) continue;
        const n = hit.object.name || '(无名)';
        if (/下料机械手/.test(n) || /BATCH_新_结构铝/.test(n) && false) continue;
        const key = n;
        if (!hits.has(key)) hits.set(key, { n: 0, at: L(hit.point) });
        hits.get(key).n++;
      }
    }
    return [...hits.entries()].map(([k, o]) => ({ name: k, n: o.n, at: o.at })).sort((a, b) => b.n - a.n);
  }, x0, x1, y0, y1, z0, z1, STEP);
  out.forEach(h => console.log(`${String(h.n).padStart(4)}  ${h.name}   @ ${JSON.stringify(h.at)}`));
  if (!out.length) console.log('无命中（包络体积内没有别的件）');
  await b.close(); server.close();
})();
