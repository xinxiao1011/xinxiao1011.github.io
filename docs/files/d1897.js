// 流程八 IK：夹爪抓「已盖盖的盒子」（固定台）→ 放到传送带 → 归还夹爪
// 关键：盒子总高 136.21，爪高 78 —— 抓取点必须让「爪顶」低于盒顶（盖底），否则啃盖。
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
  await new Promise(r => server.listen(9310, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 900000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
  pg.on('pageerror', e => console.log('[err] ' + e.message));
  await pg.goto(`http://127.0.0.1:9310/index.html?v=` + Date.now(), { waitUntil: 'load' });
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
      // 挂上替身夹爪 + GLB 爪头，量 gripPoint 在 J6 局部的位置
      fa.setToolMounted(true); fa.setGripMounted(true);
      setP([1.0483, 0.4472, 0.7353]);
      const gp0 = fa.gripPoint();
      const local = gp0.clone().applyMatrix4(new THREE.Matrix4().copy(fa.rigs.J6.matrixWorld).invert());
      L.push(`gripPoint 世界 (${f(gp0.x)}, ${f(gp0.y)}, ${f(gp0.z)})   J6 局部 (${f(local.x, 5)}, ${f(local.y, 5)}, ${f(local.z, 5)})`);
      const Zg = local.z, offY = local.y;
      const face = p => { setP(p); return new THREE.Vector3(0, offY, Zg).applyMatrix4(fa.rigs.J6.matrixWorld); };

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
      const fmt = (name, r) => `${name.padEnd(12)} err=${f(r.err * 1000, 4)}mm { j1: ${f(r.p[0])}, j2: ${f(r.p[1])}, j3: ${f(r.p[2])}, j5: ${f(Math.PI / 2 - r.p[1] - r.p[2])} }  爪口(${f(r.g.x)},${f(r.g.y)},${f(r.g.z)})`;

      // ---- 实测基准 ----
      const FX = 0.41650, FZ = 0.12330;     // 固定台盒心
      const FORG = 2.06850;                  // 盒 group 原点（盒底 2.0100 + 0.0585）
      const BOT = 2.01000, BOXTOP = 2.12690, LIDTOP = 2.14620;
      const BX = 0.96100, BZ = 0.76000;      // 传送带落点
      const BELTBOT = 2.00880;
      const D = 0.06300;                     // 盒原点在爪口下方 63 mm（盖顶 4.3 mm 低于掌底）
      const JAWBOT = -0.04443, JAWTOP = 0.03358;   // 爪相对爪口的竖向范围

      const G_FIX = FORG + D;                // 2.09130
      const G_BELT = BELTBOT + 0.0585 + D;   // 2.09010
      L.push('');
      L.push('==== 目标爪口高度 ====');
      L.push(`固定台抓取 爪口 ${f(G_FIX)}  爪底 ${f(G_FIX + JAWBOT)}（板面 ${BOT}，余 ${((G_FIX + JAWBOT - BOT) * 1000).toFixed(1)} mm）  爪顶 ${f(G_FIX + JAWTOP)}（盒顶 ${BOXTOP}，余 ${((BOXTOP - G_FIX - JAWTOP) * 1000).toFixed(1)} mm）`);
      L.push(`传送带放置 爪口 ${f(G_BELT)}  爪底 ${f(G_BELT + JAWBOT)}（带面 ${BELTBOT}）`);

      const KF8 = {};
      L.push('');
      L.push('==== 流程八姿态 ====');
      KF8.boxAbove8 = solve({ x: FX, y: G_FIX + 0.150, z: FZ }, [1.0483, 0.1871, 0.6915]);
      L.push(fmt('boxAbove8', KF8.boxAbove8));
      KF8.boxMid8 = solve({ x: FX, y: G_FIX + 0.070, z: FZ }, KF8.boxAbove8.p);
      L.push(fmt('boxMid8', KF8.boxMid8));
      KF8.boxGrip8 = solve({ x: FX, y: G_FIX, z: FZ }, KF8.boxMid8.p);
      L.push(fmt('boxGrip8', KF8.boxGrip8));
      KF8.beltHigh8 = solve({ x: BX, y: G_BELT + 0.150, z: BZ }, [0.8904, 0.8278, -0.3169]);
      L.push(fmt('beltHigh8', KF8.beltHigh8));
      KF8.beltDrop8 = solve({ x: BX, y: G_BELT + 0.070, z: BZ }, KF8.beltHigh8.p);
      L.push(fmt('beltDrop8', KF8.beltDrop8));
      KF8.beltSeat8 = solve({ x: BX, y: G_BELT, z: BZ }, KF8.beltDrop8.p);
      L.push(fmt('beltSeat8', KF8.beltSeat8));

      L.push('');
      L.push('==== 竖直段横向漂移 ====');
      const pathDev = (A, B_, tag, x0, z0) => {
        let maxDev = 0, at = null, minY = 9, maxY = -9, last = [];
        for (let i = 0; i <= 120; i++) {
          const t = i / 120;
          const p = [A[0] + (B_[0] - A[0]) * t, A[1] + (B_[1] - A[1]) * t, A[2] + (B_[2] - A[2]) * t];
          const g = face(p);
          const d = Math.hypot(g.x - x0, g.z - z0);
          if (d > maxDev) { maxDev = d; at = g; }
          minY = Math.min(minY, g.y); maxY = Math.max(maxY, g.y);
          last.push([g.y, d]);
        }
        L.push(`  ${tag}: 横向最大 ${f(maxDev * 1000, 2)} mm @ 爪口 y=${f(at.y)}   y ${f(minY)}~${f(maxY)}`);
        const mn = Math.min(...last.map(w => w[0]));
        const near = last.filter(q => q[0] < mn + 0.035);
        L.push('    末段 35mm 偏移: ' + near.filter((q, i) => i % 5 === 0).map(q => `${f(q[0], 3)}:${f(q[1] * 1000, 2)}`).join('  '));
      };
      pathDev(KF8.boxAbove8.p, KF8.boxMid8.p, 'boxAbove→boxMid', FX, FZ);
      pathDev(KF8.boxMid8.p, KF8.boxGrip8.p, 'boxMid→boxGrip', FX, FZ);
      pathDev(KF8.beltHigh8.p, KF8.beltDrop8.p, 'beltHigh→beltDrop', BX, BZ);
      pathDev(KF8.beltDrop8.p, KF8.beltSeat8.p, 'beltDrop→beltSeat', BX, BZ);

      L.push('');
      L.push('==== 抓取/放置时盒与爪的相对关系 ====');
      L.push(`  抓取姿态：盒顶 ${f(FORG + 0.0584)} 盒底 ${f(FORG - 0.0585)}；爪 y ${f(G_FIX + JAWBOT)}~${f(G_FIX + JAWTOP)}  → 爪完全在盒侧壁高度内`);

      fa.setGripMounted(false); fa.setToolMounted(false);
      return L.join('\n') + '\n\n@KF8 = ' + JSON.stringify(Object.fromEntries(Object.entries(KF8).map(([k, r]) => [k, {
        j1: +r.p[0].toFixed(4), j2: +r.p[1].toFixed(4), j3: +r.p[2].toFixed(4), j5: +(Math.PI / 2 - r.p[1] - r.p[2]).toFixed(4)
      }])), null, 1);
    } catch (e) { return 'ERR: ' + e.message + '\n' + (e.stack || '') + '\n' + L.join('\n'); }
  });
  console.log(res);
  await b.close(); server.close();
})();
