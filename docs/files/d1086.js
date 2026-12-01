/* probe_dock.js —— 三处法兰盘：盘面形状 + 法兰能否正上方贴合（IK 可行性 + 上方净空）
 *
 * A. 喷胶阀·安装盘 的径向剖面（每个半径上的最高点），看它到底是平盘还是碟形
 * B. 三处各解一组 IK：J6 原点（Ψ52 平底）落在盘心正上方 + 0.05 mm
 * C. 每处沿轴线竖直扫描：法兰下降通道是否被挡（r ≤ 40 mm 圆柱内、盘顶以上 220 mm）
 */
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs'), os = require('os');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin', PORT = 9584;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.stl': 'model/stl', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d);
  });
});
const wait = ms => new Promise(r => setTimeout(r, ms));

const SEATS = [
  { key: 'grip', name: '夹爪盘', obj: '末端放置台_夹爪01', cx: -0.20523, cz: 0.86743, top: 2.12740 },
  { key: 'cup', name: '吸盘盘', obj: '末端放置台_吸盘01_alu', cx: -0.44224, cz: 0.87056, top: 2.12812 },
  { key: 'valve', name: '喷胶阀·安装盘', obj: '喷胶阀 · 安装盘', cx: -0.63471, cz: 0.87296, top: 2.29200 },
];

(async () => {
  let b = null;
  try {
    await new Promise((r, j) => { server.on('error', j); server.listen(PORT, r); });
    b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 900000, userDataDir: path.join(os.tmpdir(), 'wb_d_' + Date.now()), args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
    const pg = await b.newPage();
    await pg.setViewport({ width: 900, height: 700 });
    pg.on('pageerror', e => console.log('[pageerror]', e.message));
    await pg.goto('http://127.0.0.1:' + PORT + '/index.html?v=' + Date.now(), { waitUntil: 'load' });
    await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
    await wait(800);

    /* ---------- A. 安装盘径向剖面 + 三处上方遮挡 ---------- */
    const A = await pg.evaluate((SEATS) => {
      const T = window.__THREE, v = window.__twin, MM = 1 / 0.00238555;
      v.scene.updateMatrixWorld(true);
      const rc = new T.Raycaster();
      const out = {};

      // A1 安装盘剖面
      let obj = null;
      v.scene.traverse(o => { if (o.isMesh && o.name === '喷胶阀 · 安装盘') obj = o; });
      const S = SEATS.find(s => s.key === 'valve');
      const prof = [];
      for (let rm = 0; rm <= 75; rm += 2.5) {
        let hi = -Infinity;
        for (let a = 0; a < 12; a++) {
          const th = a * Math.PI / 6;
          rc.set(new T.Vector3(S.cx + rm / MM * Math.cos(th), S.top + 0.05, S.cz + rm / MM * Math.sin(th)), new T.Vector3(0, -1, 0));
          const h = rc.intersectObject(obj, false);
          if (h.length) hi = Math.max(hi, h[0].point.y);
        }
        prof.push({ r: rm, y: hi === -Infinity ? null : +(hi).toFixed(4) });
      }
      out.valveProfile = prof;

      // A2 三处上方 0~220 mm、r ≤ 40 mm 圆柱里有什么（排除自身）
      out.above = {};
      const SAMPLES = [];
      for (let rm = 0; rm <= 40; rm += 4) for (let a = 0; a < 12; a++) {
        const th = a * Math.PI / 6;
        SAMPLES.push([rm / MM * Math.cos(th), rm / MM * Math.sin(th)]);
      }
      for (const s of SEATS) {
        const hitParts = new Map();
        for (const [dx, dz] of SAMPLES) {
          rc.set(new T.Vector3(s.cx + dx, s.top + 0.22, s.cz + dz), new T.Vector3(0, -1, 0));
          for (const h of rc.intersectObjects(v.scene.children, true)) {
            const o = h.object;
            if (!o.isMesh || !o.visible) continue;
            if (o.name === s.obj || /GRIP_SEATED|CUP_SEATED/.test((o.parent && o.parent.name) || '')) {
              if (o.name === s.obj) continue;
            }
            const y = +(h.point.y).toFixed(4);
            if (y < s.top - 0.002) continue;          // 低于盘面不管
            const nm = o.name || '(无名)';
            const cur = hitParts.get(nm);
            if (!cur || y < cur.y) hitParts.set(nm, { y, at: [+(h.point.x).toFixed(3), +(h.point.z).toFixed(3)] });
            break;                                    // 只看最近的一层
          }
        }
        out.above[s.key] = [...hitParts.entries()].map(([nm, o]) => ({ nm, y: o.y, at: o.at }));
      }
      return out;
    }, SEATS);
    console.log('=== 喷胶阀·安装盘 径向剖面（r mm → 顶面 y）');
    console.log('   ' + A.valveProfile.map(p => `${p.r}:${p.y === null ? '空' : p.y}`).join('  '));
    console.log('=== 盘面上方 220 mm 内的遮挡（r ≤ 40 mm）');
    for (const k of Object.keys(A.above)) console.log('   ' + k + ': ' + JSON.stringify(A.above[k]));

    /* ---------- B. IK：法兰贴盘 ---------- */
    const B = await pg.evaluate((SEATS) => {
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
        for (let it = 0; it < 400; it++) {
          const g = face(p);
          const err = [g.x - t.x, g.y - t.y, g.z - t.z], n = Math.hypot(...err);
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
        const g = face(best.p);
        return { p: best.p, err: best.n, g };
      };
      const coarse = t => {
        let best = null;
        for (let j1 = 0; j1 <= 3.35; j1 += 0.06)
          for (let j2 = -0.7; j2 <= 1.45; j2 += 0.05)
            for (let j3 = -0.85; j3 <= 0.95; j3 += 0.05) {
              const p = face([j1, j2, j3]), d = Math.hypot(p.x - t.x, p.y - t.y, p.z - t.z);
              if (!best || d < best.d) best = { d, p: [j1, j2, j3] };
            }
        return best;
      };
      const res = [];
      const GAP = 0.00012;
      for (const s of SEATS) {
        const t = { x: s.cx, y: s.top + GAP, z: s.cz };
        const c = coarse(t), r = refine(c.p, t);
        // 分支：同一目标的全部候选（粗搜 top-6 里各自的收敛结果）
        const cands = [];
        const all = [];
        for (let j1 = 0; j1 <= 3.35; j1 += 0.06)
          for (let j2 = -0.7; j2 <= 1.45; j2 += 0.05)
            for (let j3 = -0.85; j3 <= 0.95; j3 += 0.05) {
              const p = face([j1, j2, j3]), d = Math.hypot(p.x - t.x, p.y - t.y, p.z - t.z);
              all.push({ d, p: [j1, j2, j3] });
            }
        all.sort((a, b) => a.d - b.d);
        const seen = [];
        for (const a of all) {
          if (seen.length >= 8) break;
          if (seen.some(s2 => Math.abs(s2.p[0] - a.p[0]) < 0.25 && Math.abs(s2.p[1] - a.p[1]) < 0.2 && Math.abs(s2.p[2] - a.p[2]) < 0.2)) continue;
          const rr = refine(a.p, t);
          if (rr.err < 2e-5) seen.push({ p: rr.p, err: rr.err, g: rr.g });
        }
        res.push({
          key: s.key, name: s.name, target: [+t.x.toFixed(5), +t.y.toFixed(5), +t.z.toFixed(5)],
          errMM: +(r.err * 418.9).toFixed(3),
          j1: +r.p[0].toFixed(4), j2: +r.p[1].toFixed(4), j3: +r.p[2].toFixed(4), j5: +(Math.PI / 2 - r.p[1] - r.p[2]).toFixed(4),
          branches: seen.map(o => ({ j1: +o.p[0].toFixed(3), j2: +o.p[1].toFixed(3), j3: +o.p[2].toFixed(3), err: +(o.err * 418.9).toFixed(3) })),
        });
      }
      return res;
    }, SEATS);
    console.log('\n=== IK（J6 原点落盘心上方 0.05 mm，工具轴竖直）');
    for (const r of B) console.log('   ' + JSON.stringify(r));
  } catch (e) { console.error('FAIL:', e && e.message); }
  finally { try { if (b) await b.close(); } catch (e) { } try { server.close(); } catch (e) { } }
})();
