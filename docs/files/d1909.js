/* solve120d.js —— 以「阀组最低点 = 针尖」为准，重解点胶阀全部姿态
 *
 * 1) 针尖 = 整个阀组里 y 最小的那个顶点（不再假设轴线位置）
 * 2) 贴盘 dock：J6 原点落在安装盘圆心正上方 + 0.05 mm
 * 3) 挂上时保持世界位姿（不跳），针尖在 J6 局部是固定点 p_local
 * 4) 涂胶四角 = 芯片四角正上方 3 mm（2.0202），XZ 沿用旧姿态实测的四个角
 */
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs'), os = require('os');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin', PORT = 9597;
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
    b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 900000, userDataDir: path.join(os.tmpdir(), 'wb_sd_' + Date.now()), args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
    const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
    pg.on('pageerror', e => console.log('[pageerror]', e.message));
    await pg.goto('http://127.0.0.1:' + PORT + '/index.html?v=' + Date.now(), { waitUntil: 'load' });
    await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
    await wait(800);

    const out = await pg.evaluate(() => {
      const THREE = window.__THREE, v = window.__twin, fa = v.flowAction;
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
      const solver = (fn, t, hint) => {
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
        let p = hint.slice(), best = { p: p.slice(), n: Infinity };
        for (let it = 0; it < 600; it++) {
          const g = fn(p);
          const err = [g.x - t[0], g.y - t[1], g.z - t[2]], n = Math.hypot(...err);
          if (n < best.n) best = { p: p.slice(), n };
          if (n < 1e-8) break;
          const eps = 1e-5, J = [];
          for (let k = 0; k < 3; k++) { const q = p.slice(); q[k] += eps; const gq = fn(q); J.push([(gq.x - g.x) / eps, (gq.y - g.y) / eps, (gq.z - g.z) / eps]); }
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
        return { p: best.p, err: best.n };
      };

      /* 阀组 + 针尖（最低顶点） */
      let vg = null;
      v.scene.traverse(o => { if (o.isMesh && /安装盘/.test(o.name || '')) { let q = o; while (q.parent && q.parent !== v.scene) q = q.parent; vg = q; } });
      v.root.updateMatrixWorld(true);
      const lowest = () => {
        let by = Infinity, bp = null, nm = '';
        vg.traverse(o => {
          if (!o.isMesh || !o.geometry || !o.geometry.attributes) return;
          const pa = o.geometry.attributes.position, m = o.matrixWorld, p = new THREE.Vector3();
          for (let i = 0; i < pa.count; i++) {
            p.fromBufferAttribute(pa, i).applyMatrix4(m);
            if (p.y < by) { by = p.y; bp = p.clone(); nm = o.name; }
          }
        });
        return { p: bp, nm, y: by };
      };
      const L0 = lowest();

      /* 贴盘 */
      const DISC = { cx: -0.63471, cz: 0.87296, top: 2.29200 };
      const GAP = 0.00012;
      const j6of = p => { setP(p); return new THREE.Vector3(0, 0, 0).applyMatrix4(fa.rigs.J6.matrixWorld); };
      const dock = solver(j6of, [DISC.cx, DISC.top + GAP, DISC.cz], [-0.2097, 0.5715, 0.4246]);

      /* 挂上（保持世界位姿）→ 针尖在 J6 局部的固定点 */
      setP(dock.p);
      fa.rigs.J6.attach(vg);
      v.root.updateMatrixWorld(true);
      const tipLocal = fa.rigs.J6.worldToLocal(L0.p.clone());
      const needleOf = p => { setP(p); return tipLocal.clone().applyMatrix4(fa.rigs.J6.matrixWorld); };
      const tipAtDock = needleOf(dock.p);

      /* 目标 */
      const P0 = L0.p;
      const TIP = {
        vlvGrip: [P0.x, P0.y, P0.z],
        vlvAbove: [P0.x, P0.y + 0.16, P0.z],
        glueUp: [0.533, 2.1102, -0.122],
        G_A: [0.505, 2.0202, -0.150],
        G_B: [0.561, 2.0202, -0.150],
        G_C: [0.561, 2.0202, -0.094],
        G_D: [0.505, 2.0202, -0.094],
      };
      const HINT = {
        vlvAbove: [-0.1736, 0.7128, 0.4224], vlvGrip: [-0.1736, 0.853, 0.3928],
        glueUp: [1.3319, 0.7974, 0.6243], G_A: [1.3525, 0.8862, 0.627], G_B: [1.364, 0.8962, 0.5718],
        G_C: [1.3188, 0.8167, 0.5748], G_D: [1.3051, 0.8022, 0.6309],
      };
      const poses = {};
      for (const k of Object.keys(TIP)) {
        const r = solver(needleOf, TIP[k], HINT[k]);
        const g = needleOf(r.p);
        poses[k] = {
          j1: +r.p[0].toFixed(4), j2: +r.p[1].toFixed(4), j3: +r.p[2].toFixed(4),
          j5: +(Math.PI / 2 - r.p[1] - r.p[2]).toFixed(4),
          errMM: +(Math.hypot(g.x - TIP[k][0], g.y - TIP[k][1], g.z - TIP[k][2]) * 418.9).toFixed(4),
          j6y: +(j6of(r.p).y).toFixed(4),
        };
      }
      v.scene.attach(vg);
      v.root.updateMatrixWorld(true);

      return {
        needleParked: L0.p.toArray().map(n => +n.toFixed(5)), needlePart: L0.nm,
        tipLocal: tipLocal.toArray().map(n => +n.toFixed(6)),
        tipAtDock: tipAtDock.toArray().map(n => +n.toFixed(5)),
        dockZLocal: +tipLocal.z.toFixed(6),
        dock: { j1: +dock.p[0].toFixed(4), j2: +dock.p[1].toFixed(4), j3: +dock.p[2].toFixed(4), j5: +(Math.PI / 2 - dock.p[1] - dock.p[2]).toFixed(4), errMM: +(dock.err * 418.9).toFixed(4), j6y: +j6of(dock.p).y.toFixed(5) },
        poses, TIP,
      };
    });
    console.log(JSON.stringify(out, null, 1));
    fs.writeFileSync(path.join(__dirname, 'patch120d.json'), JSON.stringify(out, null, 1));
  } catch (e) { console.error('FAIL:', e && e.stack || e); }
  finally { try { if (b) await b.close(); } catch (e) { } try { server.close(); } catch (e) { } }
})();
