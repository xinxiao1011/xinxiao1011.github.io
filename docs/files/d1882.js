// 解流程二各关键帧：目标 = 吸盘吸附面（法兰下 0.237 m 的点），约束 j5 = π/2 − j2 − j3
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
  await new Promise(r => server.listen(9288, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
  pg.on('pageerror', e => console.log('[pageerror] ' + e.message));
  await pg.goto('http://127.0.0.1:9288/index.html?v=1', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 800));

  const res = await pg.evaluate(() => {
    const THREE = window.__THREE, v = window.__twin, fa = v.flowAction;
    const f = (x, n = 4) => (+x).toFixed(n);
    const YAX = new THREE.Vector3(0, 1, 0), XAX = new THREE.Vector3(1, 0, 0), ZAX = new THREE.Vector3(0, 0, 1);

    const setP = p => {
      fa.rigs.J1.quaternion.setFromAxisAngle(YAX, p[0]);
      fa.rigs.J2.quaternion.setFromAxisAngle(XAX, p[1]);
      fa.rigs.J3.quaternion.setFromAxisAngle(XAX, p[2]);
      fa.rigs.J4.quaternion.setFromAxisAngle(ZAX, 0);
      fa.rigs.J5.quaternion.setFromAxisAngle(XAX, Math.PI / 2 - p[1] - p[2]);
      fa.rigs.J6.quaternion.setFromAxisAngle(ZAX, p[0]);
      v.root.updateMatrixWorld(true);
    };
    // 吸盘吸附面 = J6 局部 z=0.1063 处（世界法兰下 0.236）
    const vacFace = p => { setP(p); return new THREE.Vector3(0, 0, 0.1063).applyMatrix4(fa.rigs.J6.matrixWorld); };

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
      let p = p0.slice(), best = { p: p.slice(), n: Infinity };
      for (let it = 0; it < 120; it++) {
        const g = vacFace(p);
        const err = [g.x - target.x, g.y - target.y, g.z - target.z];
        const n = Math.hypot(...err);
        if (n < best.n) best = { p: p.slice(), n };
        if (n < 2e-6) break;
        const eps = 1e-5, J = [];
        for (let k = 0; k < 3; k++) {
          const q = p.slice(); q[k] += eps;
          const gq = vacFace(q);
          J.push([(gq.x - g.x) / eps, (gq.y - g.y) / eps, (gq.z - g.z) / eps]);
        }
        const Jt = [0, 1, 2].map(c => J.map(r => r[c]));
        let dp = null;
        for (const lam of [1e-6, 1e-4, 1e-2, 1e-1, 1, 10]) {
          const A = [0, 1, 2].map(i => [0, 1, 2].map(j =>
            Jt[i].reduce((s, _, k) => s + Jt[i][k] * J[k][j], 0) + (i === j ? lam : 0)));
          const rhs = [0, 1, 2].map(i => -Jt[i].reduce((s, _, k) => s + Jt[i][k] * err[k], 0));
          const cand = solve3(A, rhs);
          if (cand) { dp = cand; break; }
        }
        if (!dp) break;
        const mx = Math.max(...dp.map(Math.abs));
        const sc = mx > 0.10 ? 0.10 / mx : 1;
        for (let k = 0; k < 3; k++) p[k] += dp[k] * sc;
      }
      const g = vacFace(best.p);
      return { p: best.p, err: best.n, g };
    };

    // 目标点（吸附面世界坐标）
    const VAC = { x: -0.443, y: 1.876, z: 0.871 };
    const LID = { x: 0.4165, z: 0.1233 };            // 流程一结束：盒盖位置（盖顶 2.1365）
    const SEAT_B = { x: 0.414, z: -0.122 };          // 盖子台中间格（盖底 2.0100，盖厚 0.0191）
    const SEAT_C = { x: 0.533, z: -0.122 };          // 盖子台最左格
    const CHIP = { x: -0.0782, z: -2.0226 };         // 工装75 顶面 2.3851
    const BELT = { x: 0.961, z: 0.760 };             // 传送带承料面 2.0088

    const jobs = [
      // 名称, 目标, 初值候选
      ['vacAbove', { x: VAC.x, y: VAC.y + 0.10, z: VAC.z }, [[0.10, 0.55, 0.60], [0.10, 0.40, 0.68], [0.14, 0.70, 0.50]]],
      ['vacGrip', { x: VAC.x, y: VAC.y, z: VAC.z }, [[0.10, 0.75, 0.50], [0.10, 0.60, 0.62], [0.14, 0.90, 0.35]]],
      ['lidAbove', { x: LID.x, y: 2.1365 + 0.22, z: LID.z }, [[1.05, 0.19, 0.69], [1.05, 0.30, 0.60]]],
      ['lidGrip', { x: LID.x, y: 2.1365, z: LID.z }, [[1.05, 0.30, 0.63], [1.05, 0.45, 0.50]]],
      ['seatBAbove', { x: SEAT_B.x, y: 2.0291 + 0.22, z: SEAT_B.z }, [[1.10, 0.15, 0.72], [1.16, 0.25, 0.62]]],
      ['seatB', { x: SEAT_B.x, y: 2.0291, z: SEAT_B.z }, [[1.10, 0.30, 0.70], [1.16, 0.45, 0.55]]],
      ['chipAbove', { x: CHIP.x, y: 2.3851 + 0.20, z: CHIP.z }, [[2.90, 0.05, 0.68], [2.90, -0.05, 0.75], [3.0, 0.15, 0.60]]],
      ['chipGrip', { x: CHIP.x, y: 2.3851, z: CHIP.z }, [[2.90, 0.20, 0.70], [2.90, 0.30, 0.62], [2.9361, 0.7813, -0.1718]]],
      ['beltAbove', { x: BELT.x, y: 2.0088 + 0.0072 + 0.20, z: BELT.z }, [[0.89, 0.83, -0.32], [0.89, 0.90, -0.28]]],
      ['beltGrip', { x: BELT.x, y: 2.0088 + 0.0072, z: BELT.z }, [[0.89, 1.34, -0.41], [0.89, 1.30, -0.35], [0.89, 1.25, -0.45], [0.89, 1.38, -0.30]]],
      ['seatCAbove', { x: SEAT_C.x, y: 2.0172 + 0.20, z: SEAT_C.z }, [[1.16, 0.15, 0.75], [1.22, 0.25, 0.65]]],
      ['seatC', { x: SEAT_C.x, y: 2.0172, z: SEAT_C.z }, [[1.16, 0.32, 0.70], [1.22, 0.45, 0.58]]],
    ];
    const out = [];
    // 传送带低位：continuation（逐步下降）
    {
      const start = { x: BELT.x, y: 2.216, z: BELT.z };
      let p = (ik([0.89, 0.9366, -0.2802], start).p).slice();
      for (let y = 2.206; y >= 2.0155; y -= 0.010) {
        const t = { x: BELT.x, y, z: BELT.z };
        const r = ik(p, t);
        p = r.p;
        if (y === 2.0155 || Math.abs(y - 2.016) < 0.006) {
          const j5 = Math.PI / 2 - p[1] - p[2];
          out.push(`beltLow y=${y.toFixed(4)} err=${f(r.err * 1000, 3)}mm { j1: ${f(p[0])}, j2: ${f(p[1])}, j3: ${f(p[2])}, j5: ${f(j5)} } face=(${f(r.g.x,4)},${f(r.g.y,4)},${f(r.g.z,4)})`);
        }
      }
    }
    for (const [name, t, cands] of jobs) {
      let best = null;
      for (const c of cands) {
        const r = ik(c, t);
        if (!best || r.err < best.err) best = r;
        if (best.err < 1e-5) break;
      }
      const j5 = Math.PI / 2 - best.p[1] - best.p[2];
      out.push(`${name.padEnd(12)} err=${f(best.err * 1000, 3)}mm  { j1: ${f(best.p[0])}, j2: ${f(best.p[1])}, j3: ${f(best.p[2])}, j5: ${f(j5)} }` +
        `  face=(${f(best.g.x, 4)},${f(best.g.y, 4)},${f(best.g.z, 4)})`);
    }
    return out.join('\n');
  });
  console.log(res);
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
