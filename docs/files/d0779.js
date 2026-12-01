/* 第 114 轮 · IK：让 J6 原点（= 法兰贴合面中心）精确落在夹爪法兰盘顶面中心 */
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs'), os = require('os');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin', PORT = 9459;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.stl': 'model/stl', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d);
  });
});
(async () => {
  let b = null;
  try {
    await new Promise((r, j) => { server.on('error', j); server.listen(PORT, r); });
    b = await puppeteer.launch({
      executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new',
      protocolTimeout: 600000, userDataDir: path.join(os.tmpdir(), 'wb_ik114_' + Date.now()),
      args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'],
    });
    const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
    pg.on('pageerror', e => console.log('[pageerror] ' + e.message));
    await pg.goto('http://127.0.0.1:' + PORT + '/index.html?v=' + Date.now(), { waitUntil: 'load' });
    await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
    await new Promise(r => setTimeout(r, 800));

    const res = await pg.evaluate((TGT, ABOVE) => {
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
      const face = p => { setP(p); return new THREE.Vector3(0, 0, 0).applyMatrix4(fa.rigs.J6.matrixWorld); };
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
        for (let it = 0; it < 300; it++) {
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
              Jt[i].reduce((s, _, k) => s + Jt[i][k] * J[k][j], 0) + (i === j ? lam : 0)));
            const rhs = [0, 1, 2].map(i => -Jt[i].reduce((s, _, k) => s + Jt[i][k] * err[k], 0));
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
        for (let j1 = 0; j1 <= 3.35; j1 += 0.05) {
          for (let j2 = -0.7; j2 <= 1.45; j2 += 0.04) {
            for (let j3 = -0.85; j3 <= 0.95; j3 += 0.04) {
              const p = face([j1, j2, j3]);
              const d = Math.hypot(p.x - t.x, p.y - t.y, p.z - t.z);
              if (!best || d < best.d) best = { d, p: [j1, j2, j3] };
              if (best.d < 0.008) break;
            }
          }
        }
        return best;
      };
      const solve = (t, hint) => {
        let r = hint ? refine(hint, t) : null;
        if (!r || r.err > 1e-4) {
          const c = coarse(t), r2 = refine(c.p, t);
          if (!r || r2.err < r.err) r = r2;
        }
        return r;
      };
      const fmt = (name, r) => {
        const j5 = Math.PI / 2 - r.p[1] - r.p[2];
        return { name, errMM: +(r.err * 418.9).toFixed(3), j1: +f(r.p[0]), j2: +f(r.p[1]), j3: +f(r.p[2]), j5: +f(j5), at: [+f(r.g.x), +f(r.g.y), +f(r.g.z)] };
      };

      const lo = solve(TGT);
      const up = solve(ABOVE, lo.p);
      L.push(fmt('dock (贴盘)', lo));
      L.push(fmt('above(上抬)', up));

      // 顺带量一下法兰面（J6 原点平面）与盘的接触情况
      setP(lo.p);
      const j6 = fa.rigs.J6.getWorldPosition(new THREE.Vector3());
      L.push({ j6: [+f(j6.x, 5), +f(j6.y, 5), +f(j6.z, 5)] });
      return L;
    }, { x: -0.20527, y: 2.12752, z: 0.86750 }, { x: -0.20527, y: 2.27752, z: 0.86750 });
    console.log(JSON.stringify(res, null, 1));
  } catch (e) { console.error('FAIL', e.stack || e); }
  finally { try { if (b) await b.close(); } catch (e) { } try { server.close(); } catch (e) { } }
})();
