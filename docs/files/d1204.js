// 座位剖面探针：隐藏点胶阀后，俯视打射线 + 自下方向上打，输出「顶面高度」与「是否有底」
// node probe_seat.js [X0 X1 Z0 Z1] [N]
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
const a = process.argv.slice(2).map(Number);
const [X0, X1, Z0, Z1, N] = a.length >= 4 ? [a[0], a[1], a[2], a[3], a[4] || 21] : [-0.79, -0.58, 0.76, 0.98, 21];
(async () => {
  await new Promise(r => server.listen(9247, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 800, height: 600 });
  await pg.goto('http://127.0.0.1:9247/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 600));
  const res = await pg.evaluate(async (X0, X1, Z0, Z1, N) => {
    const THREE = await import('/lib/three.module.min.js');
    const v = window.__twin;
    if (v.dispenseValve) v.dispenseValve.group.visible = false;
    const isValve = o => /^回旋式点胶阀/.test(o.name);
    const rc = new THREE.Raycaster();
    const skip = new Set([v.flowAction && v.flowAction.standIn, v.flowAction && v.flowAction.box].filter(Boolean));
    const pick = h => !skip.has(h.object) && !isValve(h.object);
    const grid = [], names = [];
    for (let j = 0; j < N; j++) {
      const row = [];
      const z = Z0 + (Z1 - Z0) * (j / (N - 1));
      for (let i = 0; i < N; i++) {
        const x = X0 + (X1 - X0) * (i / (N - 1));
        // 自上而下
        rc.set(new THREE.Vector3(x, 2.9, z), new THREE.Vector3(0, -1, 0));
        const hit = rc.intersectObjects(v.meshes, false).filter(pick)[0];
        // 自下而上（从台面下 30 mm 起）
        rc.set(new THREE.Vector3(x, 2.09, z), new THREE.Vector3(0, 1, 0));
        const up = rc.intersectObjects(v.meshes, false).filter(pick)[0];
        const top = hit ? +hit.point.y.toFixed(3) : null;
        const bot = up ? +up.point.y.toFixed(3) : null;
        row.push({ x: +x.toFixed(3), z: +z.toFixed(3), top, bot, n: hit ? hit.object.name : '' });
        if (hit) names.push(hit.object.name);
      }
      grid.push(row);
    }
    return { grid, names: [...new Set(names)] };
  }, X0, X1, Z0, Z1, N);

  console.log('列: x =', res.grid[0].map(c => c.x).filter((_, i) => i % 2 === 0).join(' '));
  res.grid.forEach(row => {
    const top = row.map(c => c.top === null ? '  --  ' : (c.top >= 2.19 ? '[##]  ' : (c.top >= 2.13 ? '[..]  ' : ' ' + c.top.toFixed(3).slice(2) + ' '))).join('');
    console.log(`z=${row[0].z.toFixed(3)}  ${top}`);
  });
  console.log('names:', res.names.join(' | '));
  // 打印中心线数值
  const mid = res.grid[Math.floor(N / 2)];
  console.log('中心线 z=' + mid[0].z.toFixed(3) + '  ' + mid.filter((_, i) => i % 2 === 0).map(c => `x${c.x}:${c.top}/${c.bot}`).join('  '));
  await b.close(); server.close();
})();
