/* solve120e.js —— 吸盘三组姿态：法兰面压在「末端放置台_吸盘01_alu」顶面 2.12812 上
 * 约束：J6 原点（= Φ52 平底法兰面中心）落在盘心正上方 + 0.05 mm
 *   vacIn    贴盘（0.05 mm）
 *   vacOut   抬起 18 mm（末段慢速下压前的悬停位）
 *   vacOutUp 抬起 55 mm（进出工位的高位）
 */
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs'), os = require('os');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin', PORT = 9602;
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
    b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 900000, userDataDir: path.join(os.tmpdir(), 'wb_se_' + Date.now()), args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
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
        for (let it = 0; it < 500; it++) {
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
      const solveAll = t => {
        let best = { p: null, n: Infinity };
        for (let a = -0.5; a <= 0.5; a += 0.1) for (let b = 0.5; b <= 1.15; b += 0.05) for (let c = 0.2; c <= 0.55; c += 0.05) {
          if (Math.abs(Math.PI / 2 - b - c) > 1.25) continue;
          const g = j6of([a, b, c]);
          const n = Math.hypot(g.x - t[0], g.y - t[1], g.z - t[2]);
          if (n < 0.09 && n < best.n) best = { p: [a, b, c], n };
        }
        if (!best.p) {
          for (let a = -1.2; a <= 1.2; a += 0.15) for (let b = 0.4; b <= 1.25; b += 0.06) for (let c = 0.1; c <= 0.65; c += 0.06) {
            const g = j6of([a, b, c]);
            const n = Math.hypot(g.x - t[0], g.y - t[1], g.z - t[2]);
            if (Math.abs(Math.PI / 2 - b - c) > 1.3) continue;
            if (n < 0.16 && n < best.n) best = { p: [a, b, c], n };
          }
        }
        if (!best.p) return { p: null, err: Infinity };
        return newton(best.p, t);
      };

      const DISC = { x: -0.44224, y: 2.12812, z: 0.87056 };
      const GAP = 0.00005;
      const TGT = {
        vacIn: [DISC.x, DISC.y + GAP, DISC.z],
        vacOut: [DISC.x, DISC.y + GAP + 0.018, DISC.z],
        vacOutUp: [DISC.x, DISC.y + GAP + 0.055, DISC.z],
      };
      const HINT = { vacIn: [-0.0157, 0.8455, 0.4156], vacOut: [-0.0157, 0.83, 0.42], vacOutUp: [-0.0157, 0.80, 0.43] };
      const res = {}, poses = {};
      for (const k of Object.keys(TGT)) {
        let r = newton(HINT[k], TGT[k]);
        if (r.n > 1e-6) r = solveAll(TGT[k]);
        const g = j6of(r.p);
        poses[k] = { j1: +r.p[0].toFixed(4), j2: +r.p[1].toFixed(4), j3: +r.p[2].toFixed(4), j5: +(Math.PI / 2 - r.p[1] - r.p[2]).toFixed(4) };
        res[k] = { ...poses[k], errMM: +(Math.hypot(g.x - TGT[k][0], g.y - TGT[k][1], g.z - TGT[k][2]) * 418.9).toFixed(4), j6y: +g.y.toFixed(5), j6x: +g.x.toFixed(5), j6z: +g.z.toFixed(5) };
      }
      // 贴盘实测：把真吸盘 attach 上去，量盘顶面与法兰面的缝
      let cup = null;
      v.scene.traverse(o => { if (o.name === 'CUP_SEATED') cup = o; });
      let seam = null;
      if (cup) {
        setP([poses.vacIn.j1, poses.vacIn.j2, poses.vacIn.j3]);
        const j6y = new T.Vector3(0, 0, 0).applyMatrix4(fa.rigs.J6.matrixWorld).y;
        const top = new T.Box3().setFromObject(cup).max.y;
        seam = { j6y: +j6y.toFixed(5), cupTop: +top.toFixed(5), gapMM: +((j6y - top) * 418.9).toFixed(3) };
      }
      return { poses, res, seam, disc: DISC };
    });
    console.log(JSON.stringify(out, null, 1));
    fs.writeFileSync(path.join(__dirname, 'patch120e.json'), JSON.stringify(out, null, 1));
  } catch (e) { console.error('FAIL:', e && e.stack || e); }
  finally { try { if (b) await b.close(); } catch (e) { } try { server.close(); } catch (e) { } }
})();
