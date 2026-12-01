// 流程七 IK：盖子台中间格（吸盖）+ 固定台坑盒子（扣盖），并检查竖直段横向漂移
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
  await new Promise(r => server.listen(9304, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 900000, args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
  pg.on('pageerror', e => console.log('[err] ' + e.message));
  await pg.goto(`http://127.0.0.1:9304/index.html?v=` + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(900);

  const res = await pg.evaluate(() => {
    const THREE = window.__THREE, v = window.__twin, fa = v.flowAction, L = [];
    try {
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
      fa.setVacMounted(true);
      setP([1.3265, 0.6122, 0.7073]);
      const vp0 = fa.vacPoint();
      const local = vp0.clone().applyMatrix4(new THREE.Matrix4().copy(fa.rigs.J6.matrixWorld).invert());
      const Zg = local.z;
      L.push(`吸附面 J6 局部 z = ${f(Zg, 5)}`);
      const face = p => { setP(p); return new THREE.Vector3(0, 0, Zg).applyMatrix4(fa.rigs.J6.matrixWorld); };

      const solve3 = (A, bv) => {
        const M = A.map((r, i) => [...r, bv[i]]);
        for (let c = 0; c < 3; c++) {
          let piv = c;
          for (let r = c + 1; r < 3; r++) if (Math.abs(M[r][c]) > Math.abs(M[piv][c])) piv = r;
          if (Math.abs(M[piv][c]) < 1e-12) return null;
          [M[c], M[piv]] = [M[piv], M[c]];
          for (let r = 0; r < 3; r++) { if (r === c) continue; const k = M[r][c] / M[c][c]; for (let j = c; j < 4; j++) M[r][j] -= k * M[c][j]; }
        }
        return [M[0][3] / M[0][0], M[1][3] / M[1][1], M[2][3] / M[2][2]];
      };
      const refine = (p0, t) => {
        let p = p0.slice(), best = { p: p.slice(), n: Infinity };
        for (let it = 0; it < 400; it++) {
          const g = face(p);
          const err = [g.x - t.x, g.y - t.y, g.z - t.z];
          const n = Math.hypot(...err);
          if (n < best.n) best = { p: p.slice(), n };
          if (n < 1e-10) break;
          const eps = 1e-5, J = [];
          for (let k = 0; k < 3; k++) { const q = p.slice(); q[k] += eps; const gq = face(q); J.push([(gq.x - g.x) / eps, (gq.y - g.y) / eps, (gq.z - g.z) / eps]); }
          const Jt = [0, 1, 2].map(c => J.map(r => r[c]));
          let dp = null;
          for (const lam of [1e-11, 1e-10, 1e-9, 1e-8, 1e-6, 1e-4, 1e-2, 1e-1, 1]) {
            const A = [0, 1, 2].map(i => [0, 1, 2].map(j => Jt[i].reduce((s2, _, k) => s2 + Jt[i][k] * J[k][j], 0) + (i === j ? lam : 0)));
            const rhs = [0, 1, 2].map(i => -Jt[i].reduce((s2, _, k) => s2 + Jt[i][k] * err[k], 0));
            const cand = solve3(A, rhs); if (cand) { dp = cand; break; }
          }
          if (!dp) break;
          const mx = Math.max(...dp.map(Math.abs));
          const sc = mx > 0.06 ? 0.06 / mx : 1;
          for (let k = 0; k < 3; k++) p[k] += dp[k] * sc;
        }
        return { p: best.p, err: best.n, g: face(best.p) };
      };
      const coarse = t => {
        let best = null;
        for (let j1 = -3.35; j1 <= 3.35; j1 += 0.05)
          for (let j2 = -0.85; j2 <= 1.55; j2 += 0.04)
            for (let j3 = -0.95; j3 <= 1.05; j3 += 0.04) {
              const p = face([j1, j2, j3]);
              const d = Math.hypot(p.x - t.x, p.y - t.y, p.z - t.z);
              if (!best || d < best.d) best = { d, p: [j1, j2, j3] };
            }
        return best;
      };
      const solve = (t, hint) => {
        let r = hint ? refine(hint, t) : null;
        if (!r || r.err > 1e-5) { const c = coarse(t); const r2 = refine(c.p, t); if (!r || r2.err < r.err) r = r2; }
        return r;
      };
      const fmt = (name, r) => `${name.padEnd(12)} err=${f(r.err * 1000, 4)}mm { j1: ${f(r.p[0])}, j2: ${f(r.p[1])}, j3: ${f(r.p[2])}, j5: ${f(Math.PI / 2 - r.p[1] - r.p[2])} }  吸附面(${f(r.g.x)},${f(r.g.y)},${f(r.g.z)})`;

      // ---- 实测基准（probe_flow7 / probe_lid7）----
      const SX = 0.41400, SZ = -0.12200;   // 盖子台中间格（盒盖所在）
      const LIDTOP = 2.02910;              // 盖顶（吸盘吸附面）
      const LIDABOVE = 2.24910;            // 盖上方（+220mm，与流程二 seatBAbove 同高）
      const BX = 0.41650, BZ = 0.12330;    // 固定台坑·盒子
      const RIM = 2.12691, EPS = 0.0002;   // 盒口顶面
      const LID_H = 0.0191;
      const CAPBOT = RIM + EPS;            // 盖底落点 2.12711
      const CAPTOP = CAPBOT + LID_H;       // 盖顶 = 吸附面 2.14621
      const CAPABOVE = CAPTOP + 0.220;     // 上方 2.36621

      L.push('');
      L.push('==== 流程七目标 ====');
      const KF7 = {};
      KF7.seatAbove7 = solve({ x: SX, y: LIDABOVE, z: SZ }, [1.2934, 0.3005, 0.8317]);
      L.push(fmt('seatAbove7', KF7.seatAbove7));
      KF7.seatGrip7 = solve({ x: SX, y: LIDTOP, z: SZ }, [1.2934, 0.5562, 0.8267]);
      L.push(fmt('seatGrip7', KF7.seatGrip7));
      KF7.capAbove7 = solve({ x: BX, y: CAPABOVE, z: BZ }, [1.0483, 0.2624, 0.7144]);
      L.push(fmt('capAbove7', KF7.capAbove7));
      KF7.capMid7 = solve({ x: BX, y: CAPTOP + 0.100, z: BZ }, [1.0483, 0.30, 0.72]);
      L.push(fmt('capMid7', KF7.capMid7));
      KF7.capDrop7 = solve({ x: BX, y: CAPTOP, z: BZ }, KF7.capMid7.p);
      L.push(fmt('capDrop7', KF7.capDrop7));

      L.push('');
      L.push('==== 竖直段横向漂移 ====');
      const pathDev = (A, B, tag, x0, z0) => {
        let maxDev = 0, at = null, minY = 9, maxY = -9;
        for (let i = 0; i <= 120; i++) {
          const t = i / 120;
          const p = [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t];
          const g = face(p);
          const d = Math.hypot(g.x - x0, g.z - z0);
          if (d > maxDev) { maxDev = d; at = g; }
          minY = Math.min(minY, g.y); maxY = Math.max(maxY, g.y);
        }
        L.push(`  ${tag}: 横向最大 ${f(maxDev * 1000, 2)} mm @ 吸附面 y=${f(at.y)}   y ${f(minY)}~${f(maxY)}`);
        // 末段（离落位 40 mm 内）逐 5 mm 看偏移
        const yy = []; for (let i = 0; i <= 120; i++) { const t = i / 120; const p = [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t]; const g = face(p); yy.push([g.y, Math.hypot(g.x - x0, g.z - z0)]); }
        const near = yy.filter(q => q[0] < Math.min(...yy.map(w => w[0])) + 0.040);
        L.push('    末段40mm逐5mm偏移: ' + near.filter((q, i) => i % 6 === 0).map(q => `${f(q[0], 3)}:${f(q[1] * 1000, 2)}mm`).join('  '));
      };
      pathDev(KF7.seatAbove7.p, KF7.seatGrip7.p, 'seatAbove→seatGrip', SX, SZ);
      pathDev(KF7.capAbove7.p, KF7.capMid7.p, 'capHigh→capMid', BX, BZ);
      pathDev(KF7.capMid7.p, KF7.capDrop7.p, 'capMid→capDrop', BX, BZ);

      fa.setVacMounted(false);
      return L.join('\n') + '\n\n@KF7 = ' + JSON.stringify(Object.fromEntries(Object.entries(KF7).map(([k, r]) => [k, {
        j1: +r.p[0].toFixed(4), j2: +r.p[1].toFixed(4), j3: +r.p[2].toFixed(4), j5: +(Math.PI / 2 - r.p[1] - r.p[2]).toFixed(4)
      }])), null, 1);
    } catch (e) { return 'ERR: ' + e.message + '\n' + (e.stack || '') + '\n' + L.join('\n'); }
  });
  console.log(res);
  await b.close(); server.close();
})();
