/* solve120c.js —— 贴盘姿态 + 真实针尖的偏心 IK（针尖取几何实测，不用魔法数）
 *
 * 口径改成「挂上时保持世界位姿」（attach 不重定位），于是：
 *   · 阀在贴盘那一刻纹丝不动 → 法兰贴盘由姿态唯一决定；
 *   · 针尖在 J6 局部就是一个固定点 p_local（含横向偏心），胶线姿态按它反解。
 */
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs'), os = require('os');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin', PORT = 9593;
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
    b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 900000, userDataDir: path.join(os.tmpdir(), 'wb_sc_' + Date.now()), args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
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
      const solveNm = (fn, t, hint) => {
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

      /* 1. 真实针尖（出胶组件里离轴最近的最低点） */
      let needle = null, valveGroup = null;
      v.scene.traverse(o => {
        if (o.isMesh && /出胶组件/.test(o.name || '')) {
          const pa = o.geometry.attributes.position, m = o.matrixWorld, p = new THREE.Vector3();
          let bestY = Infinity, bp = null;
          for (let i = 0; i < pa.count; i++) {
            p.fromBufferAttribute(pa, i).applyMatrix4(m);
            if (Math.hypot(p.x + 0.684, p.z - 0.867) > 0.012) continue;
            if (p.y < bestY) { bestY = p.y; bp = p.clone(); }
          }
          if (bp) needle = bp;
        }
        if (o.isMesh && /安装盘/.test(o.name || '')) {
          let q = o; while (q.parent && q.parent !== v.scene) q = q.parent; valveGroup = q;
        }
      });
      if (!needle || !valveGroup) throw new Error('针尖/阀组定位失败');

      /* 2. 贴盘姿态：J6 = 盘心 + 0.05 mm */
      const DISC = { cx: -0.63471, cz: 0.87296, top: 2.29200 };
      const GAP = 0.00012;
      const j6of = p => { setP(p); return new THREE.Vector3(0, 0, 0).applyMatrix4(fa.rigs.J6.matrixWorld); };
      const dock = solveNm(j6of, [DISC.cx, DISC.top + GAP, DISC.cz], [-0.2097, 0.5715, 0.4246]);

      /* 3. 在贴盘姿态下挂阀（保持世界位姿），反求针尖的 J6 局部点 */
      setP(dock.p);
      const holder = new THREE.Object3D();
      holder.matrixAutoUpdate = true;
      fa.rigs.J6.attach(valveGroup);
      v.root.updateMatrixWorld(true);
      const tipLocal = fa.rigs.J6.worldToLocal(needle.clone());

      // 针尖函数
      const needleOf = p => { setP(p); return tipLocal.clone().applyMatrix4(fa.rigs.J6.matrixWorld); };
      // 校验：贴盘姿态下针尖应回到原位
      const tipNow = needleOf(dock.p);

      /* 4. 胶线姿态（针尖目标沿用旧姿态实测值） */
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
        const r = solveNm(needleOf, TIP[k], HINT[k]);
        const g = needleOf(r.p);
        poses[k] = {
          j1: +r.p[0].toFixed(4), j2: +r.p[1].toFixed(4), j3: +r.p[2].toFixed(4),
          j5: +(Math.PI / 2 - r.p[1] - r.p[2]).toFixed(4),
          errMM: +(Math.hypot(g.x - TIP[k][0], g.y - TIP[k][1], g.z - TIP[k][2]) * 418.9).toFixed(4),
        };
      }
      // 复原阀
      v.scene.attach(valveGroup);
      v.root.updateMatrixWorld(true);

      return {
        needleWorld: needle.toArray().map(n => +n.toFixed(6)),
        tipLocal: tipLocal.toArray().map(n => +n.toFixed(6)),
        tipLocalLen: +tipLocal.length().toFixed(6),
        tipAfterDock: tipNow.toArray().map(n => +n.toFixed(6)),
        tipDockDeltaMM: +(tipNow.clone().sub(needle).length() * 418.9).toFixed(4),
        dock: { j1: +dock.p[0].toFixed(4), j2: +dock.p[1].toFixed(4), j3: +dock.p[2].toFixed(4), j5: +(Math.PI / 2 - dock.p[1] - dock.p[2]).toFixed(4), errMM: +(dock.err * 418.9).toFixed(4) },
        poses,
      };
    });
    console.log(JSON.stringify(out, null, 1));
    fs.writeFileSync(path.join(__dirname, 'patch120c.json'), JSON.stringify(out, null, 1));
  } catch (e) { console.error('FAIL:', e && e.stack || e); }
  finally { try { if (b) await b.close(); } catch (e) { } try { server.close(); } catch (e) { } }
})();
