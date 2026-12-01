// 诊断：gripPoint 对各关节的灵敏度，确认雅可比是否可用
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    s.end(d);
  });
});
(async () => {
  await new Promise(r => server.listen(9233, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'],
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
  pg.on('pageerror', e => console.log('[pageerror] ' + e.message));
  await pg.goto('http://127.0.0.1:9233/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 600));

  const res = await pg.evaluate(() => {
    const THREE = window.__THREE, v = window.__twin, fa = v.flowAction;
    const f = (x, n = 5) => (+x).toFixed(n);
    const L = [];
    const setP = (j1, j2, j3, j5) => {
      fa.rigs.J1.quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), j1);
      fa.rigs.J2.quaternion.setFromAxisAngle(new THREE.Vector3(1, 0, 0), j2);
      fa.rigs.J3.quaternion.setFromAxisAngle(new THREE.Vector3(1, 0, 0), j3);
      fa.rigs.J4.quaternion.setFromAxisAngle(new THREE.Vector3(0, 0, 1), 0);
      fa.rigs.J5.quaternion.setFromAxisAngle(new THREE.Vector3(1, 0, 0), j5);
      fa.rigs.J6.quaternion.setFromAxisAngle(new THREE.Vector3(0, 0, 1), j1);
      v.root.updateMatrixWorld(true);
    };
    const base = [2.7601, 0.2580, 0.7500];
    setP(base[0], base[1], base[2], Math.PI / 2 - base[1] - base[2]);
    const g0 = fa.gripPoint();
    L.push(`base gripPoint=(${f(g0.x)},${f(g0.y)},${f(g0.z)})`);
    for (const [k, d] of [['j1', 0], ['j2', 1], ['j3', 2]]) {
      const p = base.slice(); p[d] += 0.1;
      setP(p[0], p[1], p[2], Math.PI / 2 - p[1] - p[2]);
      const g = fa.gripPoint();
      L.push(`  d/dt ${k} +0.1 → Δ=(${f((g.x - g0.x) * 1000, 2)}, ${f((g.y - g0.y) * 1000, 2)}, ${f((g.z - g0.z) * 1000, 2)}) mm`);
    }
    // 关节是否真的在动
    setP(base[0], base[1], base[2], Math.PI / 2 - base[1] - base[2]);
    const w1 = new THREE.Vector3().setFromMatrixPosition(fa.rigs.J3.matrixWorld);
    const t1 = fa.tip1.getWorldPosition(new THREE.Vector3());
    setP(base[0], base[1] + 0.5, base[2], Math.PI / 2 - base[1] - 0.5 - base[2]);
    const w2 = new THREE.Vector3().setFromMatrixPosition(fa.rigs.J3.matrixWorld);
    const t2 = fa.tip1.getWorldPosition(new THREE.Vector3());
    L.push(`J2+0.5: J3世界pos ${f(w1.x,3)},${f(w1.y,3)},${f(w1.z,3)} → ${f(w2.x,3)},${f(w2.y,3)},${f(w2.z,3)}`);
    L.push(`         tip1 ${f(t1.x,3)},${f(t1.y,3)},${f(t1.z,3)} → ${f(t2.x,3)},${f(t2.y,3)},${f(t2.z,3)}`);
    L.push(`rigs: ${['J1','J2','J3','J4','J5','J6'].map(k => k + '=' + (fa.rigs[k] ? fa.rigs[k].name : 'null')).join(' ')}`);
    L.push(`matrixAutoUpdate J2=${fa.rigs.J2.matrixAutoUpdate} tip1=${fa.tip1.matrixAutoUpdate}`);
    return L.join('\n');
  });
  console.log(res);
  await b.close(); server.close();
})();
