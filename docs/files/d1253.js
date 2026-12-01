/* probe_vclash.js —— 贴盘姿态下：机器人与点胶阀/台面 的最小间隙（三角面级）
 * 目的：确认「法兰压到安装盘 2.292」时，腕部与阀顶调节旋钮会不会撞上
 */
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs'), os = require('os');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin', PORT = 9590;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.stl': 'model/stl', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d);
  });
});
const wait = ms => new Promise(r => setTimeout(r, ms));
const POSES = {
  grip: [-0.20523, 2.12752, 0.86743],
  cup: [-0.44224, 2.12824, 0.87056],
  valve: [-0.63471, 2.29212, 0.87296],
};
(async () => {
  let b = null;
  try {
    await new Promise((r, j) => { server.on('error', j); server.listen(PORT, r); });
    b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 900000, userDataDir: path.join(os.tmpdir(), 'wb_vc_' + Date.now()), args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
    const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
    pg.on('pageerror', e => console.log('[pageerror]', e.message));
    await pg.goto('http://127.0.0.1:' + PORT + '/index.html?v=' + Date.now(), { waitUntil: 'load' });
    await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
    await wait(800);

    const out = await pg.evaluate((POSES) => {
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
        for (let it = 0; it < 400; it++) {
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
      const hints = {
        grip: [0.1756, 0.8525, 0.3973], cup: [-0.0157, 0.8455, 0.4156], valve: [-0.1701, 0.7099, 0.4231],
      };

      const res = {};
      for (const k of Object.keys(POSES)) {
        const r = refine(hints[k], POSES[k]);
        setP(r.p);
        const j6 = fa.rigs.J6.getWorldPosition(new THREE.Vector3());
        // 收集机器人侧三角面（J6 子树，含腕/法兰）
        const arms = [];
        fa.rigs.J6.traverse(o => { if (o.isMesh && o.geometry && o.geometry.attributes) arms.push(o); });
        // 目标：点胶阀整组 / 吸盘件 / 台板
        const others = [];
        v.scene.traverse(o => {
          if (!o.isMesh || !o.geometry || !o.geometry.attributes) return;
          const nm = o.name || '';
          if (/^喷胶阀/.test(nm) || /喷胶阀/.test((o.parent && o.parent.name) || '')) others.push(o);
          else if (nm === '工作台_工装01') others.push(o);
        });
        // 三角形点云 → 最近距离（只取阀件与台板三角形，机器人取采样点）
        const P = []; const tmp = new THREE.Vector3();
        for (const a of arms) {
          const pa = a.geometry.attributes.position, m = a.matrixWorld;
          const step = Math.max(1, Math.round(pa.count / 1500));
          for (let i = 0; i < pa.count; i += step) { tmp.fromBufferAttribute(pa, i).applyMatrix4(m); P.push([tmp.x, tmp.y, tmp.z]); }
        }
        const TRI = [];
        for (const o of others) {
          const g = o.geometry, ix = g.index, pa = g.attributes.position, m = o.matrixWorld;
          const n = ix ? ix.count / 3 : pa.count / 3;
          for (let t = 0; t < n; t++) {
            const tri = [];
            for (let c = 0; c < 3; c++) { const vi = ix ? ix.getX(t * 3 + c) : (t * 3 + c); tmp.fromBufferAttribute(pa, vi).applyMatrix4(m); tri.push([tmp.x, tmp.y, tmp.z]); }
            TRI.push({ tri, nm: o.name });
          }
        }
        const d2tri = (p, t) => {
          const a = t[0], bb = t[1], c = t[2];
          const abx = bb[0] - a[0], aby = bb[1] - a[1], abz = bb[2] - a[2];
          const acx = c[0] - a[0], acy = c[1] - a[1], acz = c[2] - a[2];
          const apx = p[0] - a[0], apy = p[1] - a[1], apz = p[2] - a[2];
          const d1 = abx * apx + aby * apy + abz * apz, d2 = acx * apx + acy * apy + acz * apz;
          if (d1 <= 0 && d2 <= 0) return apx * apx + apy * apy + apz * apz;
          const bpx = p[0] - bb[0], bpy = p[1] - bb[1], bpz = p[2] - bb[2];
          const d3 = abx * bpx + aby * bpy + abz * bpz, d4 = acx * bpx + acy * bpy + acz * bpz;
          if (d3 >= 0 && d4 <= d3) return bpx * bpx + bpy * bpy + bpz * bpz;
          const vc = d1 * d4 - d3 * d2;
          if (vc <= 0 && d1 >= 0 && d3 <= 0) { const v = d1 / (d1 - d3); const qx = a[0] + abx * v, qy = a[1] + aby * v, qz = a[2] + abz * v; return (p[0] - qx) ** 2 + (p[1] - qy) ** 2 + (p[2] - qz) ** 2; }
          const cpx = p[0] - c[0], cpy = p[1] - c[1], cpz = p[2] - c[2];
          const d5 = abx * cpx + aby * cpy + abz * cpz, d6 = acx * cpx + acy * cpy + acz * cpz;
          if (d6 >= 0 && d5 <= d6) return cpx * cpx + cpy * cpy + cpz * cpz;
          const vb = d5 * d2 - d1 * d6;
          if (vb <= 0 && d2 >= 0 && d6 <= 0) { const w = d2 / (d2 - d6); const qx = a[0] + acx * w, qy = a[1] + acy * w, qz = a[2] + acz * w; return (p[0] - qx) ** 2 + (p[1] - qy) ** 2 + (p[2] - qz) ** 2; }
          const va = d3 * d6 - d5 * d4;
          if (va <= 0 && (d4 - d3) >= 0 && (d5 - d6) >= 0) { const w = (d4 - d3) / ((d4 - d3) + (d5 - d6)); const qx = bb[0] + (c[0] - bb[0]) * w, qy = bb[1] + (c[1] - bb[1]) * w, qz = bb[2] + (c[2] - bb[2]) * w; return (p[0] - qx) ** 2 + (p[1] - qy) ** 2 + (p[2] - qz) ** 2; }
          const den = 1 / (va + vb + vc), w1 = vb * den, w2 = vc * den;
          const qx = a[0] + abx * w1 + acx * w2, qy = a[1] + aby * w1 + acy * w2, qz = a[2] + abz * w1 + acz * w2;
          return (p[0] - qx) ** 2 + (p[1] - qy) ** 2 + (p[2] - qz) ** 2;
        };
        let best = { d: Infinity };
        for (const p of P) for (const T of TRI) {
          const dd = d2tri(p, T.tri);
          if (dd < best.d) best = { d: dd, nm: T.nm, at: p.map(x => +x.toFixed(3)) };
        }
        res[k] = {
          j1: +r.p[0].toFixed(4), j2: +r.p[1].toFixed(4), j3: +r.p[2].toFixed(4), j5: +(Math.PI / 2 - r.p[1] - r.p[2]).toFixed(4),
          j6y: +j6.y.toFixed(5), errMM: +(r.err * 418.9).toFixed(3),
          minMM: best.d === Infinity ? null : +(Math.sqrt(best.d) * MM).toFixed(2),
          against: best.nm, at: best.at,
        };
      }
      return res;
    }, POSES);
    for (const k of Object.keys(out)) console.log(k + ' ' + JSON.stringify(out[k]));
  } catch (e) { console.error('FAIL:', e && e.message); }
  finally { try { if (b) await b.close(); } catch (e) { } try { server.close(); } catch (e) { } }
})();
