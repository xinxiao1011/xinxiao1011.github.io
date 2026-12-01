// 流程七：用顶点栅格化（不用射线）找台面01 上「装散热器的盒子」口沿与内腔
const puppeteer = require('puppeteer-core'), http = require('http'), path = require('path'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d);
  });
});
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  await new Promise(r => server.listen(9300, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 900000, args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
  pg.on('pageerror', e => console.log('[err] ' + e.message));
  await pg.goto(`http://127.0.0.1:9300/index.html?v=` + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1000);

  const out = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, L = [];
    const f = (x, n = 3) => (+x).toFixed(n);
    v.scene.updateMatrixWorld(true);

    const X0 = -0.95, X1 = -0.05, Z0 = 0.00, Z1 = 0.80, STEP = 0.005;
    const NX = Math.ceil((X1 - X0) / STEP), NZ = Math.ceil((Z1 - Z0) / STEP);
    // 每格记录「台面以上最低顶点」= 该处最高的可站面；这里我们要的是最高面（从上看）
    const top = new Float32Array(NX * NZ).fill(-99);

    const M = new T.Matrix4();
    v.scene.traverse(o => {
      if (!o.isMesh || o.visible === false) return;
      const bb = new T.Box3().setFromObject(o);
      if (bb.isEmpty()) return;
      // 只处理与目标区间相交的 mesh
      if (bb.max.x < X0 || bb.min.x > X1 || bb.max.z < Z0 || bb.min.z > Z1) return;
      if (bb.min.y > 2.40 || bb.max.y < 1.55) return;
      M.copy(o.matrixWorld);
      const pos = o.geometry.attributes.position;
      const e = M.elements;
      for (let i = 0; i < pos.count; i++) {
        const px = pos.getX(i), py = pos.getY(i), pz = pos.getZ(i);
        const wx = e[0] * px + e[4] * py + e[8] * pz + e[12];
        const wy = e[1] * px + e[5] * py + e[9] * pz + e[13];
        const wz = e[2] * px + e[6] * py + e[10] * pz + e[14];
        if (wx < X0 || wx > X1 || wz < Z0 || wz > Z1 || wy < 1.55 || wy > 2.40) continue;
        const ix = ((wx - X0) / STEP) | 0, iz = ((wz - Z0) / STEP) | 0;
        const k = iz * NX + ix;
        if (wy > top[k]) top[k] = wy;
      }
    });

    L.push('=== 台面01 顶面高程（顶点栅格化，. = ≥1.62 台面/凸起；数字 = 低于台面的最深面）===');
    L.push('       z\\x  ' + Array.from({ length: NX }, (_, i) => f(X0 + i * STEP, 2).slice(-2).padStart(3)).join(''));
    for (let iz = 0; iz < NZ; iz++) {
      let row = '', any = false;
      for (let ix = 0; ix < NX; ix++) {
        const y = top[iz * NX + ix];
        if (y < -50) { row += '  -'; continue; }
        any = true;
        row += (y < 1.62 ? f(y, 2).slice(-2) : ' .').padStart(3);
      }
      if (any) L.push(`  ${f(Z0 + iz * STEP, 3)}  ${row}`);
    }

    // 统计低洼格
    let mn = 9, at = null, mnx = 9, mxx = -9, mnz = 9, mxz = -9, n = 0;
    for (let iz = 0; iz < NZ; iz++) for (let ix = 0; ix < NX; ix++) {
      const y = top[iz * NX + ix];
      if (y < -50 || y >= 1.62) continue;
      n++;
      const x = X0 + (ix + 0.5) * STEP, z = Z0 + (iz + 0.5) * STEP;
      if (y < mn) { mn = y; at = { x, z }; }
      mnx = Math.min(mnx, x); mxx = Math.max(mxx, x); mnz = Math.min(mnz, z); mxz = Math.max(mxz, z);
    }
    L.push('');
    L.push(`=== 低洼统计（y<1.62）  格数 ${n}  最低 ${f(mn, 4)} @ (${f(at.x)}, ${f(at.z)})`);
    L.push(`  x ${f(mnx)} ~ ${f(mxx)}   z ${f(mnz)} ~ ${f(mxz)}`);
    return L.join('\n');
  });
  console.log(out);
  await b.close(); server.close();
})();
