// 抬高「取件上方 / 加热台上方」两个中转点，并逐点检查两点关节插值的整条路径高度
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
(async () => {
  await new Promise(r => server.listen(9277, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 900000, args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
  pg.on('pageerror', e => console.log('[err] ' + e.message));
  await pg.goto('http://127.0.0.1:9277/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 800));
  const res = await pg.evaluate(() => {
    const THREE = window.__THREE, v = window.__twin, fa = v.flowAction, L = [];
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
    const s = fa.rigs.J6.getWorldScale(new THREE.Vector3()).x;
    setP([0, 0.3, 0.7]);
    const gp = fa.gripPoint();
    const local = gp.clone().applyMatrix4(new THREE.Matrix4().copy(fa.rigs.J6.matrixWorld).invert());
    const Zg = local.z;
    const face = p => { setP(p); return new THREE.Vector3(0, 0, Zg).applyMatrix4(fa.rigs.J6.matrixWorld); };
    const solve3 = (A, bv) => {
      const M = A.map((r, i) => [...r, bv[i]]);
      for (let c = 0; c < 3; c++) {
        let piv = c;
        for (let r2 = c + 1; r2 < 3; r2++) if (Math.abs(M[r2][c]) > Math.abs(M[piv][c])) piv = r2;
        if (Math.abs(M[piv][c]) < 1e-12) return null;
        [M[c], M[piv]] = [M[piv], M[c]];
        for (let r2 = 0; r2 < 3; r2++) {
          if (r2 === c) continue;
          const k = M[r2][c] / M[c][c];
          for (let j = c; j < 4; j++) M[r2][j] -= k * M[c][j];
        }
      }
      return [M[0][3] / M[0][0], M[1][3] / M[1][1], M[2][3] / M[2][2]];
    };
    const refine = (p0, t) => {
      let p = p0.slice(), best = { p: p.slice(), n: Infinity };
      for (let it = 0; it < 260; it++) {
        const g = face(p);
        const err = [g.x - t.x, g.y - t.y, g.z - t.z];
        const n = Math.hypot(...err);
        if (n < best.n) best = { p: p.slice(), n };
        if (n < 1e-7) break;
        const eps = 1e-5, J = [];
        for (let k = 0; k < 3; k++) {
          const q = p.slice(); q[k] += eps;
          const gq = face(q);
          J.push([(gq.x - g.x) / eps, (gq.y - g.y) / eps, (gq.z - g.z) / eps]);
        }
        const Jt = [0, 1, 2].map(c => J.map(r2 => r2[c]));
        let dp = null;
        for (const lam of [1e-8, 1e-6, 1e-4, 1e-2, 1e-1, 1]) {
          const A = [0, 1, 2].map(i => [0, 1, 2].map(j =>
            Jt[i].reduce((s2, _, k) => s2 + Jt[i][k] * J[k][j], 0) + (i === j ? lam : 0)));
          const rhs = [0, 1, 2].map(i => -Jt[i].reduce((s2, _, k) => s2 + Jt[i][k] * err[k], 0));
          const cand = solve3(A, rhs);
          if (cand) { dp = cand; break; }
        }
        if (!dp) break;
        const mx = Math.max(...dp.map(Math.abs));
        const sc = mx > 0.08 ? 0.08 / mx : 1;
        for (let k = 0; k < 3; k++) p[k] += dp[k] * sc;
      }
      const g = face(best.p);
      return { p: best.p, err: best.n, g };
    };
    const coarse = (t) => {
      let best = null;
      for (let j1 = -3.35; j1 <= 3.35; j1 += 0.06)
        for (let j2 = -0.8; j2 <= 1.5; j2 += 0.05)
          for (let j3 = -0.9; j3 <= 1.0; j3 += 0.05) {
            const p = face([j1, j2, j3]);
            const d = Math.hypot(p.x - t.x, p.y - t.y, p.z - t.z);
            if (!best || d < best.d) best = { d, p: [j1, j2, j3] };
          }
      return best;
    };
    const solve = (t, hint) => {
      let r = hint ? refine(hint, t) : null;
      if (!r || r.err > 1e-4) {
        const c = coarse(t);
        const r2 = refine(c.p, t);
        if (!r || r2.err < r.err) r = r2;
      }
      return r;
    };
    const fmt = (name, r) => `${name.padEnd(12)} err=${f(r.err * 1000, 2)}mm { j1: ${f(r.p[0])}, j2: ${f(r.p[1])}, j3: ${f(r.p[2])}, j5: ${f(Math.PI / 2 - r.p[1] - r.p[2])} } pt=(${f(r.g.x)},${f(r.g.y)},${f(r.g.z)})`;

    const CP = { x: 0.533, z: -0.122 };
    const HP = { x: -0.52794, z: 0.41249 };
    const cand = [];
    for (const hy of [2.24, 2.28, 2.32]) cand.push([`liftA${hy}`, { x: CP.x, y: hy, z: CP.z }]);
    for (const hy of [2.16, 2.20, 2.24]) cand.push([`overH${hy}`, { x: HP.x, y: hy, z: HP.z }]);
    const KF = {};
    let hint = [1.3265, 0.3849, 0.7146];
    for (const [nm, t] of cand) {
      const r = solve(t, hint);
      KF[nm] = r;
      if (r.err < 1e-4) hint = r.p;
      L.push(fmt(nm, r));
    }
    // 路径检查：A→B 关节线性插值，每 2% 记一次爪口高度与位置
    const path = (A, B, tag) => {
      let minY = 9, at = null;
      for (let i = 0; i <= 50; i++) {
        const t = i / 50;
        const p = [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t];
        const g = face(p);
        if (g.y < minY) { minY = g.y; at = { t, g }; }
      }
      L.push(`  ${tag}: 最低爪口 ${f(minY)}（t=${f(at.t, 2)}）  位置 (${f(at.g.x)}, ${f(at.g.z)})  件底 ${f(minY - 0.0693)}`);
      return minY;
    };
    L.push('');
    // 跨盒子的那一段：从取件上方 → 加热台上方，逐点看「件底」与「是否压在盒口范围内」
    const overBox = g => (g.x > 0.36 && g.x < 0.47 && g.z > 0.068 && g.z < 0.178);
    for (const [an, ar] of Object.entries(KF)) {
      if (!an.startsWith('liftA') || ar.err > 1e-4) continue;
      for (const [bn, br] of Object.entries(KF)) {
        if (!bn.startsWith('overH') || br.err > 1e-4) continue;
        let minBottom = 9, minAt = null, boxMin = 9, boxAt = null;
        for (let i = 0; i <= 80; i++) {
          const t = i / 80;
          const p = [ar.p[0] + (br.p[0] - ar.p[0]) * t, ar.p[1] + (br.p[1] - ar.p[1]) * t, ar.p[2] + (br.p[2] - ar.p[2]) * t];
          const g = face(p);
          const bot = g.y - 0.0693;
          if (bot < minBottom) { minBottom = bot; minAt = { t, g }; }
          if (overBox(g) && bot < boxMin) { boxMin = bot; boxAt = { t, g }; }
        }
        L.push(`${an}(2.${an.slice(5)}) → ${bn}: 全程最低件底 ${f(minBottom)}（t=${f(minAt.t,2)}，位置 ${f(minAt.g.x)},${f(minAt.g.z)}）` +
          `  ｜ 压盒口时最低件底 ${boxMin > 8 ? '未经过盒子上方' : f(boxMin) + '（盒口 2.12691）'}`);
      }
    }
    return L.join('\n');
  });
  console.log(res);
  await b.close(); server.close();
})();
