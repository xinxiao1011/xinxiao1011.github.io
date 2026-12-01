/* solve120f.js —— 修正抬升量（世界单位 1 = 419 mm，与夹爪 toolAbove 的 0.15 世界 = 63 mm 对齐）
 *   吸盘：vacIn 2.12817（贴盘） / vacOut 2.15817（悬停 12.6 mm） / vacOutUp 2.27817（高位 63 mm）
 *   点胶阀：vlvAbove = 2.29212 + 0.15 = 2.44212
 */
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs'), os = require('os');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin', PORT = 9605;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.stl': 'model/stl', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d);
  });
});
const wait = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  let b = null;
  try {
    await new Promise((r, j) => { server.on('error', j); server.listen(PORT, r); });
    b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 900000, userDataDir: path.join(os.tmpdir(), 'wb_sf_' + Date.now()), args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
    const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
    pg.on('pageerror', e => console.log('[pageerror]', e.message));
    await pg.goto('http://127.0.0.1:' + PORT + '/index.html?v=' + Date.now(), { waitUntil: 'load' });
    await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
    await wait(800);

    const out = await pg.evaluate(() => {
      const T = window.__THREE, v = window.__twin, fa = v.flowAction;
      const YAX = new T.Vector3(0, 1, 0), XAX = new T.Vector3(1, 0, 0), ZAX = new T.Vector3(0, 0, 1);
      const setP = p => {
        fa.rigs.J1.quaternion.setFromAxisAngle(YAX, p[0]);
        fa.rigs.J2.quaternion.setFromAxisAngle(XAX, p[1]);
        fa.rigs.J3.quaternion.setFromAxisAngle(XAX, p[2]);
        fa.rigs.J4.quaternion.setFromAxisAngle(ZAX, 0);
        fa.rigs.J5.quaternion.setFromAxisAngle(XAX, Math.PI / 2 - p[1] - p[2]);
        fa.rigs.J6.quaternion.setFromAxisAngle(ZAX, p[0]);
        v.root.updateMatrixWorld(true);
      };
      const j6of = p => { setP(p); return new T.Vector3(0, 0, 0).applyMatrix4(fa.rigs.J6.matrixWorld); };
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
      const newton = (p0, t) => {
        let p = p0.slice(), best = { p: p.slice(), n: Infinity };
        for (let it = 0; it < 600; it++) {
          const g = j6of(p);
          const err = [g.x - t[0], g.y - t[1], g.z - t[2]], n = Math.hypot(...err);
          if (n < best.n) best = { p: p.slice(), n };
          if (n < 1e-9) break;
          const eps = 1e-5, J = [];
          for (let k = 0; k < 3; k++) { const q = p.slice(); q[k] += eps; const gq = j6of(q); J.push([(gq.x - g.x) / eps, (gq.y - g.y) / eps, (gq.z - g.z) / eps]); }
          const Jt = [0, 1, 2].map(c => J.map(r => r[c]));
          let dp = null;
          for (const lam of [1e-8, 1e-6, 1e-4, 1e-2, 1e-1, 1]) {
            const A2 = [0, 1, 2].map(i => [0, 1, 2].map(j => Jt[i].reduce((s, _, k) => s + Jt[i][k] * J[k][j], 0) + (i === j ? lam : 0)));
            const rhs = [0, 1, 2].map(i => -Jt[i].reduce((s, _, k) => s + Jt[i][k] * err[k], 0));
            const cand = solve3(A2, rhs); if (cand) { dp = cand; break; }
          }
          if (!dp) break;
          const mx = Math.max(...dp.map(Math.abs)), sc = mx > 0.08 ? 0.08 / mx : 1;
          for (let k = 0; k < 3; k++) p[k] += dp[k] * sc;
        }
        return best;
      };
      const solveAll = (t, j1r, j2r, j3r) => {
        let best = { p: null, n: Infinity };
        for (let a = j1r[0]; a <= j1r[1]; a += 0.1) for (let b = j2r[0]; b <= j2r[1]; b += 0.05) for (let c = j3r[0]; c <= j3r[1]; c += 0.05) {
          if (Math.abs(Math.PI / 2 - b - c) > 1.3) continue;
          const g = j6of([a, b, c]);
          const n = Math.hypot(g.x - t[0], g.y - t[1], g.z - t[2]);
          if (n < best.n && n < 0.12) best = { p: [a, b, c], n };
        }
        if (!best.p) return { p: null, n: Infinity };
        return newton(best.p, t);
      };

      const GAP = 0.00012;
      const CUP = { x: -0.44224, y: 2.12812, z: 0.87056 };
      const VLV = { x: -0.63471, y: 2.29200, z: 0.87296 };
      const TGT = {
        vacIn:    [CUP.x, CUP.y + GAP, CUP.z],
        vacOut:   [CUP.x, CUP.y + GAP + 0.030, CUP.z],
        vacOutUp: [CUP.x, CUP.y + GAP + 0.150, CUP.z],
        vlvAbove: [VLV.x, VLV.y + GAP + 0.150, VLV.z],
      };
      const HINT = {
        vacIn: [-0.0157, 0.8456, 0.4155], vacOut: [-0.0157, 0.8293, 0.4201], vacOutUp: [-0.0157, 0.78, 0.435],
        vlvAbove: [-0.1701, 0.5786, 0.4290],
      };
      const RANGE = { vacIn: [[-0.6, 0.6], [0.5, 1.1], [0.2, 0.55]], vacOut: [[-0.6, 0.6], [0.5, 1.1], [0.2, 0.55]], vacOutUp: [[-0.6, 0.6], [0.45, 1.1], [0.15, 0.6]], vlvAbove: [[-0.8, 0.6], [0.35, 0.95], [0.2, 0.6]] };
      const res = {};
      for (const k of Object.keys(TGT)) {
        let r = newton(HINT[k], TGT[k]);
        if (r.n > 1e-6) r = solveAll(TGT[k], ...RANGE[k]);
        const g = j6of(r.p);
        res[k] = {
          j1: +r.p[0].toFixed(4), j2: +r.p[1].toFixed(4), j3: +r.p[2].toFixed(4), j5: +(Math.PI / 2 - r.p[1] - r.p[2]).toFixed(4),
          errMM: +(Math.hypot(g.x - TGT[k][0], g.y - TGT[k][1], g.z - TGT[k][2]) * 419.1).toFixed(4),
          j6: [+g.x.toFixed(5), +g.y.toFixed(5), +g.z.toFixed(5)],
        };
      }
      return res;
    });
    console.log(JSON.stringify(out, null, 1));
    fs.writeFileSync(path.join(__dirname, 'patch120f.json'), JSON.stringify(out, null, 1));
  } catch (e) { console.error('FAIL:', e && e.stack || e); }
  finally { try { if (b) await b.close(); } catch (e) { } try { server.close(); } catch (e) { } }
})();
