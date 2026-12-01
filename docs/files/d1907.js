/* solve120b.js —— 点胶阀「法兰贴安装盘」的完整重解
 *
 * 关键：安装盘圆心 (−0.63471, 0.87296) 与阀轴 (−0.684, 0.867) 不重合（差 49.7 mm），
 * 所以「法兰贴盘」之后阀是**偏心挂**的 —— 针尖在 J6 局部不再是竖直下方，而是一个斜向量。
 * 因此 IK 必须按「针尖 = J6 原点 + R(j1)·o」来解，不能只把 J6 原点搬到目标点。
 */
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs'), os = require('os');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin', PORT = 9592;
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
    b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 900000, userDataDir: path.join(os.tmpdir(), 'wb_sb_' + Date.now()), args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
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
      const j6w = p => { setP(p); return new THREE.Vector3(0, 0, 0).applyMatrix4(fa.rigs.J6.matrixWorld); };

      /* 1. 先按「贴盘」把阀挂上，量出针尖的 J6 局部偏移 o */
      const SC = 2.386016545956327, GAP = 0.00012;
      const DISC = { cx: -0.63471, cz: 0.87296, top: 2.29200 };
      let vg = null;
      v.scene.traverse(o => {
        if (o.isMesh && /安装盘/.test(o.name || '')) {
          let p = o; while (p.parent && p.parent !== v.scene) p = p.parent; vg = p;
        }
      });
      // 阀原位（挂之前）
      const valveHome = vg.getWorldPosition(new THREE.Vector3());
      const needleHome = valveHome.clone();     // group 原点 = 针尖

      // 用「当前实现」的挂法（J6 局部 z = Z_VALVE）贴到盘上，再反算 o
      // 先解得 J6 = 盘心 + 0.05 mm
      const target0 = [DISC.cx, DISC.top + GAP, DISC.cz];
      // 简易牛顿（纯 J6 原点目标）
      const solveOrigin = (t, hint) => {
        const f = p => { setP(p); return new THREE.Vector3(0, 0, 0).applyMatrix4(fa.rigs.J6.matrixWorld); };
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
        for (let it = 0; it < 500; it++) {
          const g = f(p);
          const err = [g.x - t[0], g.y - t[1], g.z - t[2]], n = Math.hypot(...err);
          if (n < best.n) best = { p: p.slice(), n };
          if (n < 1e-8) break;
          const eps = 1e-5, J = [];
          for (let k = 0; k < 3; k++) { const q = p.slice(); q[k] += eps; const gq = f(q); J.push([(gq.x - g.x) / eps, (gq.y - g.y) / eps, (gq.z - g.z) / eps]); }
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
      const dockPose = solveOrigin(target0, [-0.2097, 0.5715, 0.4246]);

      // 把阀挂到这个姿态下的 J6 上（保持世界位置：先 attach 再反求局部 z）
      setP(dockPose.p);
      fa.rigs.J6.attach(vg);
      v.root.updateMatrixWorld(true);
      // 保持世界位置不动 → 局部 z 就是 0；但我们希望阀随 J6 走，等价于 o = J6^-1 * needleHome
      const oLocal = fa.rigs.J6.worldToLocal(needleHome.clone());
      // 复原
      v.scene.attach(vg);
      vg.position.copy(valveHome);
      vg.rotation.set(0, 0, 0);
      v.root.updateMatrixWorld(true);
      // 注意：attach 会改局部姿态，这里直接把 group 摆回原世界位置
      vg.position.copy(valveHome);

      /* 2. 带偏心的 IK：针尖 = J6 原点 + R(j1)·o */
      const needleOf = p => {
        setP(p);
        const j6 = new THREE.Vector3(0, 0, 0).applyMatrix4(fa.rigs.J6.matrixWorld);
        const off = oLocal.clone().applyQuaternion(fa.rigs.J6.getWorldQuaternion(new THREE.Quaternion()));
        return j6.add(off);
      };
      const solveNeedle = (t, hint) => {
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
        for (let it = 0; it < 500; it++) {
          const g = needleOf(p);
          const err = [g.x - t[0], g.y - t[1], g.z - t[2]], n = Math.hypot(...err);
          if (n < best.n) best = { p: p.slice(), n };
          if (n < 1e-8) break;
          const eps = 1e-5, J = [];
          for (let k = 0; k < 3; k++) { const q = p.slice(); q[k] += eps; const gq = needleOf(q); J.push([(gq.x - g.x) / eps, (gq.y - g.y) / eps, (gq.z - g.z) / eps]); }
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

      /* 3. 针尖目标点（沿用旧姿态实测出来的那组） */
      const TIP = {
        vlvAbove: [-0.683997, 2.288270, 0.867008],
        vlvGrip: [-0.683997, 2.128270, 0.867008],
        glueUp: [0.533048, 2.110212, -0.122030],
        G_A: [0.504988, 2.020149, -0.150025],
        G_B: [0.561045, 2.020260, -0.150019],
        G_C: [0.561028, 2.020195, -0.094030],
        G_D: [0.504991, 2.020176, -0.093982],
      };
      const HINT = {
        vlvAbove: [-0.2097, 0.4545, 0.4054], vlvGrip: [-0.2097, 0.5715, 0.4246],
        glueUp: [1.3265, 0.4294, 0.7173], G_A: [1.3479, 0.5059, 0.7513], G_B: [1.3602, 0.5318, 0.6942],
        G_C: [1.3065, 0.5382, 0.6804], G_D: [1.2913, 0.5124, 0.7369],
      };
      const poses = {};
      for (const k of Object.keys(TIP)) {
        const r = solveNeedle(TIP[k], HINT[k]);
        const g = needleOf(r.p);
        poses[k] = {
          j1: +r.p[0].toFixed(4), j2: +r.p[1].toFixed(4), j3: +r.p[2].toFixed(4),
          j5: +(Math.PI / 2 - r.p[1] - r.p[2]).toFixed(4),
          errMM: +(r.err * 418.9).toFixed(4),
          tipErrMM: +(Math.hypot(g.x - TIP[k][0], g.y - TIP[k][1], g.z - TIP[k][2]) * 418.9).toFixed(4),
        };
      }
      // 贴盘姿态的 J6 实际位置
      setP(dockPose.p);
      const j6d = new THREE.Vector3(0, 0, 0).applyMatrix4(fa.rigs.J6.matrixWorld);

      return {
        needleHome: needleHome.toArray().map(n => +n.toFixed(6)),
        needleOfDock: (() => { const g = needleOf(dockPose.p); return g.toArray().map(n => +n.toFixed(6)); })(),
        dockDeltaMM: (() => { const g = needleOf(dockPose.p); return +(Math.hypot(g.x - needleHome.x, g.y - needleHome.y, g.z - needleHome.z) * 418.9).toFixed(4); })(),
        oLocal: oLocal.toArray().map(n => +n.toFixed(6)),
        oHorizMM: +(Math.hypot(oLocal.x, oLocal.y) * 418.9).toFixed(2),
        oDownMM: +(Math.abs(oLocal.z) * 418.9).toFixed(2),
        zValveLocal: +(-oLocal.z).toFixed(6),
        dockJ6: [+j6d.x.toFixed(5), +j6d.y.toFixed(5), +j6d.z.toFixed(5)],
        dockPose: { j1: +dockPose.p[0].toFixed(4), j2: +dockPose.p[1].toFixed(4), j3: +dockPose.p[2].toFixed(4), errMM: +(dockPose.err * 418.9).toFixed(4) },
        poses, TIP,
      };
    });
    console.log(JSON.stringify(out, null, 1));
    fs.writeFileSync(path.join(__dirname, 'patch120b.json'), JSON.stringify(out, null, 1));
  } catch (e) { console.error('FAIL:', e && e.stack || e); }
  finally { try { if (b) await b.close(); } catch (e) { } try { server.close(); } catch (e) { } }
})();
