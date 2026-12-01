// 流程四 IK：“夹爪爪口中心(gripPoint)” 落在目标点，工具轴竖直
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
  await new Promise(r => server.listen(9236, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
  pg.on('pageerror', e => console.log('[pageerror] ' + e.message));
  await pg.goto('http://127.0.0.1:9236/index.html?v=1', { waitUntil: 'load' });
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
    L.push(`J6 world scale = ${f(s, 6)}`);

    // —— 求 grip 点相对 J6 的局部 z ——
    setP([0, 0.3, 0.7]);
    const gp = fa.gripPoint();
    const local = gp.clone().applyMatrix4(new THREE.Matrix4().copy(fa.rigs.J6.matrixWorld).invert());
    const Zg = local.z;
    L.push(`grip 局部 = (${f(local.x, 5)}, ${f(local.y, 5)}, ${f(Zg, 5)})   世界点 (${f(gp.x)},${f(gp.y)},${f(gp.z)})`);

    const face = p => { setP(p); return new THREE.Vector3(0, 0, Zg).applyMatrix4(fa.rigs.J6.matrixWorld); };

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
        const Jt = [0, 1, 2].map(c => J.map(r => r[c]));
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
      for (let j1 = -3.35; j1 <= 3.35; j1 += 0.06) {
        for (let j2 = -0.8; j2 <= 1.5; j2 += 0.05) {
          for (let j3 = -0.9; j3 <= 1.0; j3 += 0.05) {
            const p = face([j1, j2, j3]);
            const d = Math.hypot(p.x - t.x, p.y - t.y, p.z - t.z);
            if (!best || d < best.d) best = { d, p: [j1, j2, j3] };
          }
        }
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
    const fmt = (name, r) => {
      const j5 = Math.PI / 2 - r.p[1] - r.p[2];
      return `${name.padEnd(12)} err=${f(r.err * 1000, 2)}mm { j1: ${f(r.p[0])}, j2: ${f(r.p[1])}, j3: ${f(r.p[2])}, j5: ${f(j5)} } pt=(${f(r.g.x)},${f(r.g.y)},${f(r.g.z)})`;
    };

    /* ---------- 流程四目标点 ---------- */
    const TH = Math.atan2(0.1396, 0.12);               // 斜面角 ≈ 0.8607
    const n = { x: -Math.sin(TH), y: Math.cos(TH) };   // 斜面法线
    const Q = { x: 0.410, y: 2.0243, z: 0.709 };       // 散热器底面中心落位（斜面上）
    const H = 0.0573, GAP = 0.012;

    const reqs = [
      ['pushWatch', { x: 0.910, y: 2.260, z: -0.165 }],     // 推料台正上方（取件前的对位）
      ['pushWait',  { x: 0.910, y: 2.260, z: 0.120 }],      // 顶出时的让位观察点（件会升到 2.578，必须退开）
      ['pushWatch2', { x: 0.910, y: 2.180, z: -0.165 }],    // 备选
      ['beltAbove4', { x: 0.914, y: 2.170, z: 0.760 }],     // 带面上方
      ['beltGrip4', { x: 0.914, y: 2.0781, z: 0.760 }],     // 带面抓件：件顶 2.0661 + 12 mm
      ['calibAbove', { x: 0.385, y: 2.230, z: 0.709 }],     // 斜台上方
      ['calibDrop', { x: 0.3849, y: 2.1150, z: 0.709 }],    // 释放位（水平·距斜面法向 33 mm）
      ['calibGrip', { x: 0.3853, y: 2.0755, z: 0.709 }],    // 抓倾斜件
      ['chipAbove4', { x: 0.533, y: 2.210, z: -0.122 }],    // 芯片上方
      ['chipDrop4', { x: 0.533, y: 2.0895, z: -0.122 }],    // 放到胶线上：底 2.0202 → 顶 2.0775 + 12 mm
    ];
    const KF = {};
    let hint = null;
    for (const [nm, t] of reqs) {
      const r = solve(t, hint);
      KF[nm] = r.p; hint = r.p;
      L.push(fmt(nm, r));
    }
    L.push('');
    L.push(`TH=${f(TH)} n=(${f(n.x)},${f(n.y)}) Q=(${f(Q.x)},${f(Q.y)},${f(Q.z)}) H=${H} GAP=${GAP}`);
    L.push('--- JS 常量 ---');
    for (const [k, p] of Object.entries(KF)) {
      const j5 = Math.PI / 2 - p[1] - p[2];
      L.push(`  ${k}: { j1: ${f(p[0])}, j2: ${f(p[1])}, j3: ${f(p[2])}, j5: ${f(j5)} },`);
    }
    L.push(`  Zg: ${f(Zg, 5)}`);
    return L.join('\n');
  });
  console.log(res);
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
