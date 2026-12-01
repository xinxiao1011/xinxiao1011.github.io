// 流程七：搬运区（盖子台 → 固定台盒）净空普查 —— 用射线测「盖底/吸盘顶部 上下有无遮挡」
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
  await new Promise(r => server.listen(9307, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 900000, args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
  pg.on('pageerror', e => console.log('[err] ' + e.message));
  await pg.goto('http://127.0.0.1:9307/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1000);

  const out = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, L = [];
    const f = (x, n = 3) => (+x).toFixed(n);
    v.scene.updateMatrixWorld(true);

    // 顶点栅格化：x 0.28~0.58, z -0.26~0.26，看每格最高顶点
    const X0 = 0.28, X1 = 0.58, Z0 = -0.26, Z1 = 0.26, ST = 0.01;
    const NX = Math.ceil((X1 - X0) / ST), NZ = Math.ceil((Z1 - Z0) / ST);
    const top = new Float32Array(NX * NZ).fill(-99);
    const who = new Array(NX * NZ).fill('');
    const M = new T.Matrix4();
    v.scene.traverse(o => {
      if (!o.isMesh || o.visible === false) return;
      if (/^FLOW_|^RIG_J/.test(o.name || '')) return;
      let p = o.parent, skip = false;
      while (p) { if (/^FLOW_|^RIG_J/.test(p.name || '')) { skip = true; break; } p = p.parent; }
      if (skip) return;
      const bx = new T.Box3().setFromObject(o);
      if (bx.isEmpty() || bx.max.x < X0 || bx.min.x > X1 || bx.max.z < Z0 || bx.min.z > Z1) return;
      if (bx.min.y > 2.70 || bx.max.y < 1.90) return;
      M.copy(o.matrixWorld);
      const pos = o.geometry.attributes.position, e = M.elements;
      for (let i = 0; i < pos.count; i++) {
        const px = pos.getX(i), py = pos.getY(i), pz = pos.getZ(i);
        const wx = e[0] * px + e[4] * py + e[8] * pz + e[12];
        const wy = e[1] * px + e[5] * py + e[9] * pz + e[13];
        const wz = e[2] * px + e[6] * py + e[10] * pz + e[14];
        if (wx < X0 || wx > X1 || wz < Z0 || wz > Z1 || wy < 1.90 || wy > 2.70) continue;
        const k = (((wz - Z0) / ST) | 0) * NX + (((wx - X0) / ST) | 0);
        if (wy > top[k]) { top[k] = wy; who[k] = o.name || o.type; }
      }
    });

    L.push('=== 搬运区最高顶点（每 10 mm） · 台面/凸台/盒口 都在 2.01~2.13，高的才是障碍 ===');
    L.push('   z\\x   ' + Array.from({ length: NX }, (_, i) => (i % 5 === 0 ? (X0 + i * ST).toFixed(2).slice(-2).padStart(3) : '   ')).join(''));
    for (let iz = 0; iz < NZ; iz++) {
      let row = '';
      for (let ix = 0; ix < NX; ix++) {
        const y = top[iz * NX + ix];
        row += y < -50 ? '  -' : (y < 2.0 ? '  ·' : (y < 2.09 ? '  o' : (y < 2.16 ? '  O' : (y < 2.30 ? '  #' : '  @'))));
      }
      L.push(`  ${f(Z0 + iz * ST, 3).padStart(6)} ${row}`);
    }
    L.push('  图例  · <2.00  o 2.00~2.09  O 2.09~2.16  # 2.16~2.30  @ >2.30  - 空');

    // 关键高点：找出 >2.16 的格子里最高的几个，报名字
    const highs = [];
    for (let iz = 0; iz < NZ; iz++) for (let ix = 0; ix < NX; ix++) {
      const y = top[iz * NX + ix];
      if (y > 2.16) highs.push({ y, x: X0 + (ix + 0.5) * ST, z: Z0 + (iz + 0.5) * ST, n: who[iz * NX + ix] });
    }
    highs.sort((a, c) => c.y - a.y);
    L.push('');
    L.push(`>2.16 的格数 ${highs.length}`);
    const seen = new Set();
    highs.slice(0, 14).forEach(h => {
      const k = h.n;
      if (seen.has(k) && seen.size > 6) return;
      seen.add(k);
      L.push(`  ${(h.n || '(无名)').padEnd(26)} 高 ${f(h.y, 4)} @ (${f(h.x)}, ${f(h.z)})`);
    });

    // 射线：沿「盖子台中间格 → 固定台盒」的直线，每 20 mm 打一根上射线
    const rc = new T.Raycaster();
    const tg = []; v.scene.traverse(o => { if (o.isMesh && o.visible !== false) tg.push(o); });
    const up = new T.Vector3(0, 1, 0), down = new T.Vector3(0, -1, 0);
    L.push('');
    L.push('=== 搬运直线高程剖面（从 y 3.40 向下打，第一命中 = 该处最高的结构）===');
    L.push('   盖底在搬运高度是 2.3471，剖面里所有值都必须低于它');
    let worst = -9, worstAt = null;
    for (let t = 0; t <= 1.0001; t += 0.04) {
      const x = 0.414 + (0.4165 - 0.414) * t, z = -0.122 + (0.1233 + 0.122) * t;
      rc.set(new T.Vector3(x, 3.40, z), down); rc.far = 1.80;
      const h = rc.intersectObjects(tg, false).filter(q => q.distance > 0.0005)[0];
      const yy = h ? 3.40 - h.distance : NaN;
      if (!isNaN(yy) && yy > worst) { worst = yy; worstAt = { x, z, n: h.object.name }; }
      L.push(`  (${f(x, 4)}, ${f(z, 4)}) → 顶 ${isNaN(yy) ? '无' : f(yy, 4) + '  (' + (h.object.name || '?') + ')'}`);
    }
    L.push(`  沿线最高结构 ${worst < -8 ? '---' : f(worst, 4) + ' @ (' + f(worstAt.x) + ', ' + f(worstAt.z) + ') ' + worstAt.n}  → 与盖底 2.3471 的余量 ${worst < -8 ? '---' : ((2.3471 - worst) * 1000).toFixed(1) + ' mm'}`);

    // 吸盘顶部区域（x 0.39~0.44, z -0.15~0.15）到 2.70 有无遮挡
    L.push('');
    L.push('=== 吸盘杆上方（Φ56，x/z ±0.03，从 2.40 到 2.70）===');
    let anyH = 0;
    for (let dx = -0.03; dx <= 0.031; dx += 0.015) for (let dz = -0.15; dz <= 0.151; dz += 0.05) {
      rc.set(new T.Vector3(0.4165 + dx, 2.40, 0.1233 + dz), up); rc.far = 0.6;
      const h = rc.intersectObjects(tg, false).filter(q => q.distance > 0.0005)[0];
      if (h) { anyH++; if (anyH < 5) L.push(`  (${f(0.4165 + dx)}, ${f(0.1233 + dz)}) 遮挡 ${f(2.40 + h.distance, 4)} (${h.object.name})`); }
    }
    L.push(`  遮挡点数 ${anyH}`);
    return L.join('\n');
  });
  console.log(out);
  await b.close(); server.close();
})();
