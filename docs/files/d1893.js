// 重解「台面01」四个姿态：落点挪到加热台 +X 面（带三点的那面）正前方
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
  const PORT = 9289;
  await new Promise(r => server.listen(PORT, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 900000, args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
  pg.on('pageerror', e => console.log('[err] ' + e.message));
  await pg.goto(`http://127.0.0.1:${PORT}/index.html?v=` + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(800);

  const res = await pg.evaluate(() => {
   try {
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
      for (let it = 0; it < 300; it++) {
        const g = face(p);
        const err = [g.x - t.x, g.y - t.y, g.z - t.z];
        const n = Math.hypot(...err);
        if (n < best.n) best = { p: p.slice(), n };
        if (n < 1e-8) break;
        const eps = 1e-5, J = [];
        for (let k = 0; k < 3; k++) {
          const q = p.slice(); q[k] += eps;
          const gq = face(q);
          J.push([(gq.x - g.x) / eps, (gq.y - g.y) / eps, (gq.z - g.z) / eps]);
        }
        const Jt = [0, 1, 2].map(c => J.map(r2 => r2[c]));
        let dp = null;
        for (const lam of [1e-9, 1e-8, 1e-6, 1e-4, 1e-2, 1e-1, 1]) {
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
      for (let j1 = -3.35; j1 <= 3.35; j1 += 0.05)
        for (let j2 = -0.8; j2 <= 1.5; j2 += 0.04)
          for (let j3 = -0.9; j3 <= 1.0; j3 += 0.04) {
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
    const fmt = (name, r) => `${name.padEnd(11)} err=${f(r.err * 1000, 3)}mm { j1: ${f(r.p[0])}, j2: ${f(r.p[1])}, j3: ${f(r.p[2])}, j5: ${f(Math.PI / 2 - r.p[1] - r.p[2])} }  爪口(${f(r.g.x)},${f(r.g.y)},${f(r.g.z)})`;

    // ★ 新落点：加热台 +X 面（三点所在面 x=-0.3843）正前方
    const TAB = { x: -0.240, z: 0.3523 };
    const GO = 0.0693;   // 爪口 = 件底 + gripOff
    const T = [
      ['tblHigh6', TAB.x, 2.1000 + GO, TAB.z],
      ['tblAbove6', TAB.x, 1.8275 + GO, TAB.z],
      ['tblDrop6', TAB.x, 1.65836 + GO, TAB.z],
      ['lift6', TAB.x, 2.1500 + GO, TAB.z],
    ];
    L.push('==== 新目标（加热台 +X 面正前方）====');
    const KF = {};
    let hint = [-0.1073, 0.4845, 0.7237];
    for (const [nm, x, y, z] of T) {
      const r = solve({ x, y, z }, hint);
      KF[nm] = r;
      if (r.err < 1e-4) hint = r.p;
      L.push(fmt(nm, r));
    }

    // 相邻姿态的关节插值路径：逐点看件底高度 & 与加热台/三点凸台的最近距离
    L.push('');
    L.push('==== 关节插值路径检查 ====');
    const hb = new THREE.Box3(new THREE.Vector3(-0.6716, 1.6502, 0.2688), new THREE.Vector3(-0.3725, 1.9366, 0.5561)); // 含三点凸台
    const seq = ['hotAbove6', 'tblHigh6', 'tblAbove6', 'tblDrop6'];
    const HOT = [-0.1351, 0.2577, 0.9253];
    const pathPts = (A, B, n = 60) => {
      const o = [];
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        o.push([A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t]);
      }
      return o;
    };
    const pairs = [[HOT, KF.tblHigh6.p, 'hotAbove6 → tblHigh6'], [KF.tblHigh6.p, KF.tblAbove6.p, 'tblHigh6 → tblAbove6'], [KF.tblAbove6.p, KF.tblDrop6.p, 'tblAbove6 → tblDrop6']];
    for (const [A, B, tag] of pairs) {
      let minBot = 9, at = null, minGap = 9, gapAt = null;
      for (const p of pathPts(A, B)) {
        const g = face(p);
        const bot = g.y - GO;
        if (bot < minBot) { minBot = bot; at = g; }
        // 件体（88.28 立方足迹，高 57.3）与加热台 bbox 的水平间距
        const dx = Math.max(hb.min.x - (g.x + 0.04414), 0, (g.x - 0.04414) - hb.max.x);
        const dz = Math.max(hb.min.z - (g.z + 0.04414), 0, (g.z - 0.04414) - hb.max.z);
        const dy = Math.max(hb.min.y - bot, 0, (bot + 0.0573) - hb.max.y);
        const gap = Math.hypot(dx, dz, dy);
        if (gap < minGap) { minGap = gap; gapAt = g; }
      }
      L.push(`${tag.padEnd(24)} 最低件底 ${f(minBot)}  最近与加热台间距 ${isFinite(minGap) ? f(minGap * 1000, 1) + ' mm @ (' + f(gapAt.x) + ', ' + f(gapAt.z) + ')' : 'NaN!'}`);
    }
    // 落点水平净距
    const drop = KF.tblDrop6.g;
    L.push('');
    L.push(`落点：件中心 x ${f(drop.x)} z ${f(drop.z)}；件 x 范围 ${f(drop.x - 0.04414)}~${f(drop.x + 0.04414)}`);
    L.push(`与加热台 +X 面 (x=-0.3843) 的净距 = ${f((drop.x - 0.04414 - (-0.3843)) * 1000, 1)} mm；与三点凸台最外 (x=-0.3725) 净距 = ${f((drop.x - 0.04414 - (-0.3725)) * 1000, 1)} mm`);
    return L.join('\n');
   } catch (e) { return 'ERR: ' + e.message + '\n' + (e.stack||'') + '\n' + (typeof L!=='undefined'?L.join('\n'):''); }
  });
  console.log(res);
  await b.close(); server.close();
})();
