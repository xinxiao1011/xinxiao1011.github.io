// 数值解 IK：让 gripPoint 精确落在「盒心目标点」（盒底 = 支撑面），
// 使抓起/放下时盒子高度与落位高度完全一致（无沉入、无跳变）。
// 未知量 (j1,j2,j3)，约束 j5 = π/2 − j2 − j3（保持工具轴竖直）。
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
  await new Promise(r => server.listen(9232, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'],
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
  pg.on('pageerror', e => console.log('[pageerror] ' + e.message));
  await pg.goto('http://127.0.0.1:9232/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 600));

  const res = await pg.evaluate(() => {
    const THREE = window.__THREE, v = window.__twin, fa = v.flowAction;
    const f = (x, n = 5) => (+x).toFixed(n);

    const setP = p => {
      fa.rigs.J1.quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), p[0]);
      fa.rigs.J2.quaternion.setFromAxisAngle(new THREE.Vector3(1, 0, 0), p[1]);
      fa.rigs.J3.quaternion.setFromAxisAngle(new THREE.Vector3(1, 0, 0), p[2]);
      fa.rigs.J4.quaternion.setFromAxisAngle(new THREE.Vector3(0, 0, 1), 0);
      fa.rigs.J5.quaternion.setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2 - p[1] - p[2]);
      fa.rigs.J6.quaternion.setFromAxisAngle(new THREE.Vector3(0, 0, 1), p[0]);
      v.root.updateMatrixWorld(true);
    };
    const pt = p => { setP(p); return fa.gripPoint(); };

    // 3x3 线性解（高斯消元）
    const solve3 = (A, bv) => {
      const M = A.map((r, i) => [...r, bv[i]]);
      for (let c = 0; c < 3; c++) {
        let piv = c;
        for (let r = c + 1; r < 3; r++) if (Math.abs(M[r][c]) > Math.abs(M[piv][c])) piv = r;
        if (Math.abs(M[piv][c]) < 1e-12) return null;
        [M[c], M[piv]] = [M[piv], M[c]];
        for (let r = 0; r < 3; r++) {
          if (r === c) continue;
          const k = M[r][c] / M[c][c];
          for (let j = c; j < 4; j++) M[r][j] -= k * M[c][j];
        }
      }
      return [M[0][3] / M[0][0], M[1][3] / M[1][1], M[2][3] / M[2][2]];
    };

    const ik = (p0, target) => {
      let p = p0.slice();
      let best = { p: p.slice(), n: Infinity };
      for (let it = 0; it < 80; it++) {
        const g = pt(p);
        const err = [g.x - target.x, g.y - target.y, g.z - target.z];
        const n = Math.hypot(...err);
        if (n < best.n) best = { p: p.slice(), n };
        if (n < 1e-6) break;
        const eps = 1e-5, J = [];
        for (let k = 0; k < 3; k++) {
          const q = p.slice(); q[k] += eps;
          const gq = pt(q);
          J.push([(gq.x - g.x) / eps, (gq.y - g.y) / eps, (gq.z - g.z) / eps]);
        }
        // 标准雅可比 J（行=轴，列=关节）：J[k][axis] 为第 k 关节 → 转置成 Jt[axis][joint]
        const Jt = [0, 1, 2].map(c => J.map(r => r[c]));
        // Levenberg–Marquardt: (JᵀJ + λI) dp = −Jᵀ err
        let dp = null;
        for (const lam of [1e-6, 1e-4, 1e-2, 1e-1, 1]) {
          const A = [0, 1, 2].map(i => [0, 1, 2].map(j =>
            Jt[i].reduce((s, _, k) => s + Jt[i][k] * J[k][j], 0) + (i === j ? lam : 0)));
          const rhs = [0, 1, 2].map(i => -Jt[i].reduce((s, _, k) => s + Jt[i][k] * err[k], 0));
          const cand = solve3(A, rhs);
          if (cand) { dp = cand; break; }
        }
        if (!dp) break;
        // 步长限制：单关节单步 ≤ 0.12 rad，避免跨分支
        const mx = Math.max(...dp.map(Math.abs));
        const sc = mx > 0.12 ? 0.12 / mx : 1;
        for (let k = 0; k < 3; k++) p[k] += dp[k] * sc;
      }
      const g = pt(best.p);
      return { p: best.p, err: best.n, g };
    };

    const S = fa.positions;
    const D = S.boxBottom + S.gripDrop;   // 盒心 = 支撑面 + 0.0585 + 0.062
    const jobs = [
      { name: 'srcGrip',  p0: [2.7601, 0.2580, 0.7500], t: { x: S.src.x,  y: S.seat.SRC  + D, z: S.src.z } },
      { name: 'srcAbove', p0: [2.7601, 0.0420, 0.6480], t: { x: S.src.x,  y: S.seat.SRC  + D + 0.28, z: S.src.z } },
      { name: 'beltGrip', p0: [0.8901, 0.9660, -0.2760], t: { x: S.belt.x, y: S.seat.BELT + D, z: S.belt.z } },
      { name: 'beltAbove',p0: [0.8901, 0.8190, -0.3000], t: { x: S.belt.x, y: S.seat.BELT + D + 0.28, z: S.belt.z } },
      { name: 'fixGrip',  p0: [1.0622, 0.4470, 0.7350], t: { x: S.fix.x,  y: S.seat.FIX  + D, z: S.fix.z } },
      { name: 'fixAbove', p0: [1.0472, 0.1890, 0.6900], t: { x: S.fix.x,  y: S.seat.FIX  + D + 0.28, z: S.fix.z } },
    ];
    const out = [];
    out.push(`D = boxBottom + gripDrop = ${f(D)}`);
    for (const j of jobs) {
      const r = ik(j.p0, j.t);
      const j5 = Math.PI / 2 - r.p[1] - r.p[2];
      out.push(
        `${j.name.padEnd(10)} err=${f(r.err * 1000, 3)} mm  ` +
        `{ j1: ${f(r.p[0], 4)}, j2: ${f(r.p[1], 4)}, j3: ${f(r.p[2], 4)}, j5: ${f(j5, 4)} }` +
        `   tip=(${f(r.g.x, 4)}, ${f(r.g.y, 4)}, ${f(r.g.z, 4)})`
      );
    }
    return out.join('\n');
  });

  console.log(res);
  await b.close(); server.close();
})();
