// 流程七：台面01 bbox + 完整高程分档图（找凸起的方盒）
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
  await new Promise(r => server.listen(9301, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 900000, args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
  pg.on('pageerror', e => console.log('[err] ' + e.message));
  await pg.goto(`http://127.0.0.1:9301/index.html?v=` + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1000);

  const out = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, L = [];
    const f = (x, n = 3) => (+x).toFixed(n);
    v.scene.updateMatrixWorld(true);

    // 1) 找名字带「台面01」的对象们
    L.push('=== 名字含 台面01 的对象 ===');
    v.scene.traverse(o => {
      const n = o.name || '';
      if (!/台面01|台面1/.test(n)) return;
      const bb = new T.Box3().setFromObject(o);
      if (bb.isEmpty()) return;
      L.push(`  [${o.type}] ${n}  x[${f(bb.min.x)},${f(bb.max.x)}] y[${f(bb.min.y)},${f(bb.max.y)}] z[${f(bb.min.z)},${f(bb.max.z)}]  ${((bb.max.x - bb.min.x) * 1000) | 0}×${((bb.max.y - bb.min.y) * 1000) | 0}×${((bb.max.z - bb.min.z) * 1000) | 0}mm  v=${o.geometry ? o.geometry.attributes.position.count : '-'}`);
    });

    // 2) 高程分档：区 x[-1.35,0.10] z[-0.35,1.15]
    const X0 = -1.35, X1 = 0.10, Z0 = -0.35, Z1 = 1.15, STEP = 0.0125;
    const NX = Math.ceil((X1 - X0) / STEP), NZ = Math.ceil((Z1 - Z0) / STEP);
    const top = new Float32Array(NX * NZ).fill(-99);
    const M = new T.Matrix4();
    v.scene.traverse(o => {
      if (!o.isMesh || o.visible === false) return;
      const bb = new T.Box3().setFromObject(o);
      if (bb.isEmpty()) return;
      if (bb.max.x < X0 || bb.min.x > X1 || bb.max.z < Z0 || bb.min.z > Z1) return;
      if (bb.min.y > 2.42 || bb.max.y < 1.60) return;
      M.copy(o.matrixWorld);
      const pos = o.geometry.attributes.position, e = M.elements;
      for (let i = 0; i < pos.count; i++) {
        const px = pos.getX(i), py = pos.getY(i), pz = pos.getZ(i);
        const wx = e[0] * px + e[4] * py + e[8] * pz + e[12];
        const wy = e[1] * px + e[5] * py + e[9] * pz + e[13];
        const wz = e[2] * px + e[6] * py + e[10] * pz + e[14];
        if (wx < X0 || wx > X1 || wz < Z0 || wz > Z1 || wy < 1.60 || wy > 2.42) continue;
        const k = (((wz - Z0) / STEP) | 0) * NX + (((wx - X0) / STEP) | 0);
        if (wy > top[k]) top[k] = wy;
      }
    });
    // 分档符：台面 1.650 = '·'；1.66~1.70='1'；1.70~1.80='2'；1.80~1.95='3'；1.95~2.10='4'；>2.10='5'；空='-'
    const sym = y => {
      if (y < -50) return '-';
      if (y < 1.658) return '·';
      if (y < 1.70) return '1';
      if (y < 1.80) return '2';
      if (y < 1.95) return '3';
      if (y < 2.10) return '4';
      return '5';
    };
    L.push('');
    L.push(`=== 台面01 高程分档（步长 ${STEP * 1000} mm）  · 台面1.650 / 1:1.66-1.70 / 2:1.70-1.80 / 3:1.80-1.95 / 4:1.95-2.10 / 5:>2.10 / - 空 ===`);
    L.push('        z\\x ' + Array.from({ length: NX }, (_, i) => (i % 8 === 0 ? f(X0 + i * STEP, 1).slice(-1) : ' ')).join(''));
    for (let iz = 0; iz < NZ; iz++) {
      let row = '';
      for (let ix = 0; ix < NX; ix++) row += sym(top[iz * NX + ix]);
      L.push(`  ${f(Z0 + iz * STEP, 3)}  ${row}`);
    }
    return L.join('\n');
  });
  console.log(out);
  await b.close(); server.close();
})();
