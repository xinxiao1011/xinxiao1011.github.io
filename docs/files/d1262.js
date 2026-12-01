/* 区域几何测绘：列出指定立方区域内的所有 mesh（名称 + 包围盒），
 * 并在给定中心做 5x5 竖直射线，看支撑面地形。
 * 用法: node tools/qa/probe_zone_map.js fix|belt|src
 */
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => { let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html'; fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); }); });
const ZONE = process.argv[2] || 'fix';
const Z = {
  fix:  { c: [0.4165, 2.02, 0.1233], r: [0.22, 0.18, 0.22] },
  belt: { c: [0.961, 2.10, 0.760],   r: [0.24, 0.20, 0.24] },
  src:  { c: [-0.0802, 2.15, -1.2356], r: [0.24, 0.18, 0.24] },
  cell1: { c: [0.3004, 2.15, -1.2356], r: [0.16, 0.16, 0.16] },
  cell2: { c: [0.1107, 2.15, -1.2356], r: [0.16, 0.16, 0.16] },
  tool: { c: [-0.193, 1.87, 0.959],  r: [0.18, 0.15, 0.18] },
}[ZONE];
(async () => {
  await new Promise(r => server.listen(9242, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
  await pg.goto('http://127.0.0.1:9242/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 500));
  console.log(await pg.evaluate((Z, ZONE) => {
    const THREE = window.__THREE, v = window.__twin, f = n => (+n).toFixed(4), L = [];
    const [cx, cy, cz] = Z.c, [rx, ry, rz] = Z.r;
    const zone = new THREE.Box3(new THREE.Vector3(cx - rx, cy - ry, cz - rz), new THREE.Vector3(cx + rx, cy + ry, cz + rz));
    const list = [];
    v.scene.traverse(o => {
      if (!o.isMesh || !o.geometry) return;
      const bb = new THREE.Box3().setFromObject(o);
      if (bb.isEmpty() || !zone.intersectsBox(bb)) return;
      const s = bb.getSize(new THREE.Vector3());
      list.push({ n: o.name || '(匿名)', bb, s });
    });
    L.push('=== ' + ZONE + ' 区域内 mesh ' + list.length + ' 个 ===');
    list.sort((a, b) => b.bb.max.y - a.bb.max.y);
    list.forEach(o => L.push((o.n).padEnd(26) + ' y[' + f(o.bb.min.y) + ',' + f(o.bb.max.y) + '] x[' + f(o.bb.min.x) + ',' + f(o.bb.max.x) + '] z[' + f(o.bb.min.z) + ',' + f(o.bb.max.z) + ']'));

    // 地形：以区域中心 9x9 打竖直射线（排除补的盒子）
    const targets = []; v.scene.traverse(o => { if (o.isMesh && !/^补_盒台盒子/.test(o.name)) targets.push(o); });
    const rc = new THREE.Raycaster();
    L.push('');
    L.push('=== 地形 9x9（±0.10 m，步长 25 mm；行=x，列=z）===');
    for (let i = 0; i < 9; i++) {
      const row = [];
      for (let j = 0; j < 9; j++) {
        const x = cx - 0.10 + 0.025 * i, z = cz - 0.10 + 0.025 * j;
        rc.set(new THREE.Vector3(x, 3.6, z), new THREE.Vector3(0, -1, 0));
        const h = rc.intersectObjects(targets, false)[0];
        row.push(h ? f(h.point.y) : '  --  ');
      }
      L.push('  ' + row.join(' '));
    }
    return L.join('\n');
  }, Z, ZONE));
  await b.close(); server.close();
})();
