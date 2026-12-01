/* solve120.js —— 第 120 轮：把「吸盘 / 点胶阀」的取放姿态重解到「法兰贴盘」
 *
 * 1) 先在旧姿态下把点胶阀挂到法兰上，读出 8 组姿态各自的**针尖世界坐标**（这才是真正的目标点）
 * 2) 按新口径（法兰 Φ52 平底贴到 安装盘顶面 2.2920 / 吸盘盘顶面 2.12812）解 IK
 * 3) 输出 patch120.json
 */
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs'), os = require('os');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin', PORT = 9591;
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
    b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 900000, userDataDir: path.join(os.tmpdir(), 'wb_s120_' + Date.now()), args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
    const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
    pg.on('pageerror', e => console.log('[pageerror]', e.message));
    pg.on('console', m => { const t = m.text(); if (/Flow|Twin/.test(t)) console.log('  · ' + t); });
    await pg.goto('http://127.0.0.1:' + PORT + '/index.html?v=' + Date.now(), { waitUntil: 'load' });
    await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
    await wait(800);

    const out = await pg.evaluate(() => {
      const THREE = window.__THREE, v = window.__twin, fa = v.flowAction, MM = 1 / 0.00238555;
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
          for (let r = 0; r < 3; r++) { if (r === c) continue; const k = M[r][c] / M[c][c]; for (let j = c; j < 4; j++) M[r][j] -= k * M[c][j]; }
        }
        return [M[0][3] / M[0][0], M[1][3] / M[1][1], M[2][3] / M[2][2]];
      };
      const refine = (p0, t) => {
        let p = p0.slice(), best = { p: p.slice(), n: Infinity };
        for (let it = 0; it < 500; it++) {
          const g = face(p);
          const err = [g.x - t[0], g.y - t[1], g.z - t[2]], n = Math.hypot(...err);
          if (n < best.n) best = { p: p.slice(), n };
          if (n < 1e-7) break;
          const eps = 1e-5, J = [];
          for (let k = 0; k < 3; k++) { const q = p.slice(); q[k] += eps; const gq = face(q); J.push([(gq.x - g.x) / eps, (gq.y - g.y) / eps, (gq.z - g.z) / eps]); }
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
      const coarse = t => {
        let best = null;
        for (let j1 = 0; j1 <= 3.35; j1 += 0.05)
          for (let j2 = -0.7; j2 <= 1.45; j2 += 0.04)
            for (let j3 = -0.85; j3 <= 0.95; j3 += 0.04) {
              const p = face([j1, j2, j3]), d = Math.hypot(p.x - t[0], p.y - t[1], p.z - t[2]);
              if (!best || d < best.d) best = { d, p: [j1, j2, j3] };
            }
        return best;
      };
      const solve = (t, hint) => {
        let r = hint ? refine(hint, t) : null;
        if (!r || r.err > 3e-5) { const c = coarse(t), r2 = refine(c.p, t); if (!r || r2.err < r.err) r = r2; }
        return r;
      };

      /* ---------- 1. 旧姿态下读出针尖世界坐标 ---------- */
      const OLD = {
        vlvAbove: [-0.2097, 0.4545, 0.4054],
        vlvGrip: [-0.2097, 0.5715, 0.4246],
        glueUp: [1.3265, 0.4294, 0.7173],
        G_A: [1.3479, 0.5059, 0.7513],
        G_B: [1.3602, 0.5318, 0.6942],
        G_C: [1.3065, 0.5382, 0.6804],
        G_D: [1.2913, 0.5124, 0.7369],
      };
      // 挂上阀（旧口径），再逐姿态读针尖
      let vg = null;
      v.scene.traverse(o => {
        if (o.isMesh && /安装盘/.test(o.name || '')) {
          let p = o;
          while (p.parent && p.parent !== v.scene && p.parent.type !== 'Scene') p = p.parent;
          vg = p;
        }
      });
      if (!vg) throw new Error('找不到点胶阀 group');
      console.log('[valve group] ' + vg.name + ' children=' + vg.children.length);
      setP([OLD.vlvGrip[0], OLD.vlvGrip[1], OLD.vlvGrip[2]]);
      fa.rigs.J6.attach(vg);
      vg.position.set(0, 0, 0.14065);
      vg.rotation.set(-Math.PI / 2, 0, 0);
      vg.updateMatrixWorld(true);
      v.root.updateMatrixWorld(true);
      const tips = {};
      for (const k of Object.keys(OLD)) {
        setP(OLD[k]);
        const g = vg.getWorldPosition(new THREE.Vector3());
        const j6 = fa.rigs.J6.getWorldPosition(new THREE.Vector3());
        tips[k] = { tip: [+g.x.toFixed(6), +g.y.toFixed(6), +g.z.toFixed(6)], j6: [+j6.x.toFixed(6), +j6.y.toFixed(6), +j6.z.toFixed(6)] };
      }
      // 针尖相对 J6 的局部偏移（旧）
      const localTipOld = fa.rigs.J6.worldToLocal(new THREE.Vector3(tips.vlvGrip.tip[0], tips.vlvGrip.tip[1], tips.vlvGrip.tip[2]));
      v.scene.attach(vg);
      v.root.updateMatrixWorld(true);

      /* ---------- 2. 新口径：J6 贴盘 ---------- */
      const SC = 2.386016545956327;
      const GAP = 0.00012;
      const VALVE_DISC = { cx: -0.63471, cz: 0.87296, top: 2.29200 };
      const CUP_DISC = { cx: -0.44224, cz: 0.87056, top: 2.12812 };

      // 贴盘时 J6 的位置 → 新的「J6→针尖」偏移 = 旧偏移 + (旧 J6 高度 − 新 J6 高度)… 直接由几何算：
      const dockJ6Y = VALVE_DISC.top + GAP;                 // 2.29212
      // 针尖在贴盘时应仍在原位（阀不动）：用 tips.vlvGrip.tip（旧）
      const tipY = tips.vlvGrip.tip[1];
      const newOffWorld = dockJ6Y - tipY;                    // J6 到针尖的世界距离
      const newZValveWorld = newOffWorld;                    // 针尖 = group 原点
      const newZValveLocal = newZValveWorld / SC;

      const res = { oldLocalTip: localTipOld.toArray().map(n => +n.toFixed(6)), newZValveLocal: +newZValveLocal.toFixed(6), newOffWorld: +newOffWorld.toFixed(6), poses: {}, tips };

      // 阀：8 个姿态
      const HINTS = { vlvAbove: OLD.vlvAbove, vlvGrip: OLD.vlvGrip, glueUp: OLD.glueUp, G_A: OLD.G_A, G_B: OLD.G_B, G_C: OLD.G_C, G_D: OLD.G_D };
      for (const k of Object.keys(OLD)) {
        const t0 = tips[k].tip;
        const t = [t0[0], t0[1] + newOffWorld, t0[2]];       // J6 目标 = 针尖 + 偏移
        let r = solve(t, HINTS[k]);
        res.poses[k] = {
          j1: +r.p[0].toFixed(4), j2: +r.p[1].toFixed(4), j3: +r.p[2].toFixed(4),
          j5: +(Math.PI / 2 - r.p[1] - r.p[2]).toFixed(4),
          errMM: +(r.err * 418.9).toFixed(4),
          j6: [+r.p[0], 0, 0].length ? null : null,
        };
        // 校验：解完再把针尖算回去
        setP(r.p);
        const tipNow = new THREE.Vector3(0, 0, newZValveLocal).applyMatrix4(fa.rigs.J6.matrixWorld);
        res.poses[k].tipCheck = [+tipNow.x.toFixed(5), +tipNow.y.toFixed(5), +tipNow.z.toFixed(5)];
        res.poses[k].tipWant = t0.map(n => +n.toFixed(5));
      }

      // 吸盘：贴盘 + 上方 60 mm
      const cupDock = { x: CUP_DISC.cx, y: CUP_DISC.top + GAP, z: CUP_DISC.cz };
      const r1 = solve([cupDock.x, cupDock.y, cupDock.z], [-0.0157, 0.8455, 0.4156]);
      const r2 = solve([cupDock.x, cupDock.y + 0.06 * SC, cupDock.z], r1.p);
      res.cup = {
        vacGrip: { j1: +r1.p[0].toFixed(4), j2: +r1.p[1].toFixed(4), j3: +r1.p[2].toFixed(4), j5: +(Math.PI / 2 - r1.p[1] - r1.p[2]).toFixed(4), errMM: +(r1.err * 418.9).toFixed(4), j6y: +(r1.p.length ? new THREE.Vector3().applyMatrix4(fa.rigs.J6.matrixWorld).y : 0).toFixed(5) },
        vacAbove: { j1: +r2.p[0].toFixed(4), j2: +r2.p[1].toFixed(4), j3: +r2.p[2].toFixed(4), j5: +(Math.PI / 2 - r2.p[1] - r2.p[2]).toFixed(4), errMM: +(r2.err * 418.9).toFixed(4) },
      };
      return res;
    });

    console.log(JSON.stringify(out, null, 1));
    fs.writeFileSync(path.join(__dirname, 'patch120.json'), JSON.stringify(out, null, 1));
  } catch (e) { console.error('FAIL:', e && e.stack || e); }
  finally { try { if (b) await b.close(); } catch (e) { } try { server.close(); } catch (e) { } }
})();
