/* 第 118 轮 · 精确可达性：gripPoint 固定 x=0.916 / y=2.1293，求 z 的上限
 *  A) 工具竖直（j5 = π/2 − j2 − j3），j1 全周，牛顿法 + 多初值
 *  B) 工具允许绕 X 微倾（j5 自由），看倾斜多少度能补到 z=1.5135，并报出倾角
 */
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs'), os = require('os');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin', PORT = 9540;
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
    b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 900000, userDataDir: path.join(os.tmpdir(), 'wb_ex_' + Date.now()), args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
    const pg = await b.newPage();
    await pg.setViewport({ width: 900, height: 700 });
    pg.on('pageerror', e => console.log('[pageerror]', e.message));
    await pg.goto('http://127.0.0.1:' + PORT + '/index.html?v=' + Date.now(), { waitUntil: 'load' });
    await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
    await wait(700);

    const out = await pg.evaluate(() => {
      const T = window.__THREE, v = window.__twin, fa = v.flowAction, L = [];
      const f = x => +x.toFixed(4);
      const YAX = new T.Vector3(0, 1, 0), XAX = new T.Vector3(1, 0, 0), ZAX = new T.Vector3(0, 0, 1);
      let J5MODE = 'vert';   // 'vert' = 派生, 'free' = 独立未知量
      const setP = (j1, j2, j3, j5) => {
        fa.rigs.J1.quaternion.setFromAxisAngle(YAX, j1);
        fa.rigs.J2.quaternion.setFromAxisAngle(XAX, j2);
        fa.rigs.J3.quaternion.setFromAxisAngle(XAX, j3);
        fa.rigs.J5.quaternion.setFromAxisAngle(XAX, j5);
        fa.rigs.J4.quaternion.setFromAxisAngle(ZAX, 0);
        fa.rigs.J6.quaternion.setFromAxisAngle(ZAX, j1);
        v.root.updateMatrixWorld(true);
      };
      const gp = () => fa.gripPoint();
      const j2p = new T.Vector3(); fa.rigs.J2.getWorldPosition(j2p);

      const det3 = m => m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1])
        - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0])
        + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]);

      /* 解 4 个量（j1,j2,j3 + 可选 j5），目标只有 x/y/z 三点 → 竖直模式下 3 未知量恰好定解；
         倾斜模式下固定 j5 为给定值再解 3 个，扫 j5 找可达的 z。 */
      const solve3 = (p0, tx, ty, tz, j5fix) => {
        const mk = p => {
          let j5;
          if (J5MODE === 'vert') j5 = Math.PI / 2 - p[1] - p[2];
          else j5 = j5fix;
          setP(p[0], p[1], p[2], j5);
        };
        let p = [...p0];
        for (let it = 0; it < 80; it++) {
          mk(p);
          const G = gp();
          const ex = G.x - tx, ey = G.y - ty, ez = G.z - tz;
          if (Math.hypot(ex, ey, ez) < 1e-7) break;
          const h = 1e-4, J = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
          for (let k = 0; k < 3; k++) {
            const q = [...p]; q[k] += h; mk(q);
            const G2 = gp();
            J[0][k] = (G2.x - G.x) / h; J[1][k] = (G2.y - G.y) / h; J[2][k] = (G2.z - G.z) / h;
          }
          const D = det3(J);
          if (Math.abs(D) < 1e-12) break;
          const rhs = [-ex, -ey, -ez];
          const col = k => J.map((row, i) => row.map((val, j) => j === k ? rhs[i] : val));
          const d = [det3(col(0)) / D, det3(col(1)) / D, det3(col(2)) / D];
          const s = Math.max(1, Math.abs(d[0]) / 0.3, Math.abs(d[1]) / 0.3, Math.abs(d[2]) / 0.3);
          for (let k = 0; k < 3; k++) p[k] += d[k] / s;
        }
        mk(p);
        const G = gp();
        return { p, G, err: Math.hypot(G.x - tx, G.y - ty, G.z - tz) };
      };

      const STARTS = [];
      for (let j1 = 0; j1 < 6.28; j1 += 0.785) {
        for (const j2 of [0.6, 1.1, 1.6]) for (const j3 of [-1.2, -0.6, 0.0]) STARTS.push([j1, j2, j3]);
      }

      const bestZ = (x, y, z0) => {
        // 从 z 小到大二分/递增，找最大可解 z
        let lo = z0, hi = z0 + 1.2, ok = null;
        for (let i = 0; i < 26; i++) {
          const mid = (lo + hi) / 2;
          let best = null;
          for (const s of STARTS) {
            const r = solve3(s, x, y, mid, 1.5708);
            if (r.err < 1e-5 && (!best || r.err < best.err)) best = r;
          }
          if (best) { ok = { z: mid, r: best }; lo = mid; } else hi = mid;
        }
        return ok;
      };

      // A) 工具竖直
      J5MODE = 'vert';
      L.push('=== A) 工具竖直：x=0.916 / grip y=2.1293，z 上限 ===');
      const A = bestZ(0.916, 2.1293, 1.0);
      L.push(A ? `  z_max = ${f(A.z)}   j1=${f(A.r.p[0])} j2=${f(A.r.p[1])} j3=${f(A.r.p[2])}  半径 ${f(Math.hypot(A.r.G.x - j2p.x, A.r.G.z - j2p.z))}` : '  无解');
      for (const z of [1.30, 1.3663, 1.42, 1.45, 1.50, 1.5135]) {
        let best = null;
        for (const s of STARTS) {
          const r = solve3(s, 0.916, 2.1293, z, 1.5708);
          if (r.err < 1e-5 && (!best || r.err < best.err)) best = r;
        }
        L.push(`  z=${z}  ${best ? '可达  j1=' + f(best.p[0]) + ' j2=' + f(best.p[1]) + ' j3=' + f(best.p[2]) : '不可达'}`);
      }

      // B) 工具绕 X 倾斜：j5 固定为竖直值 ∓ 倾角，扫倾角看能补多少 z
      J5MODE = 'free';
      L.push('=== B) 工具绕 X 倾斜（j5 独立）：找 z=1.5135 所需最小倾角 ===');
      for (const tilt of [0, 10, 20, 25, 30, 35, 40]) {
        const th = tilt * Math.PI / 180;
        // 工具轴朝 +z 倾（法兰往 −z 偏）：j5 = 竖直值 − θ 或 +θ，两种都试
        let hit = null;
        for (const sgn of [-1, 1]) {
          for (const s of STARTS) {
            // 先用竖直解做初值再固定 j5
            const r = solve3(s, 0.916, 2.1293, 1.5135, sgn * th + 0);
            if (r.err < 1e-5 && (!hit || r.err < hit.err)) hit = r;
          }
        }
        L.push(`  倾角 ${tilt}°  ${hit ? '可达  j1=' + f(hit.p[0]) + ' j2=' + f(hit.p[1]) + ' j3=' + f(hit.p[2]) : '不可达'}`);
      }
      return L.join('\n');
    });
    console.log(out);
  } catch (e) { console.error('FAIL:', e && e.message); }
  finally { try { if (b) await b.close(); } catch (e) { } try { server.close(); } catch (e) { } }
})();
