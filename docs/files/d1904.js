/* 第 118 轮 · 解「绕开摄像头立柱」的途经点姿态
 * 目标：grip 落在给定点（工具竖直，j5 = π/2 − j2 − j3），法兰 = grip + (0, 0.2887, 0)
 * 用法：node solve_via.js 0.72 2.55 1.00
 */
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs'), os = require('os');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin', PORT = 9542;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.stl': 'model/stl', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d);
  });
});
const wait = ms => new Promise(r => setTimeout(r, ms));
const GX = parseFloat(process.argv[2] || 0.72), GY = parseFloat(process.argv[3] || 2.55), GZ = parseFloat(process.argv[4] || 1.00);

(async () => {
  let b = null;
  try {
    await new Promise((r, j) => { server.on('error', j); server.listen(PORT, r); });
    b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 900000, userDataDir: path.join(os.tmpdir(), 'wb_vi_' + Date.now()), args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
    const pg = await b.newPage();
    await pg.setViewport({ width: 900, height: 700 });
    pg.on('pageerror', e => console.log('[pageerror]', e.message));
    await pg.goto('http://127.0.0.1:' + PORT + '/index.html?v=' + Date.now(), { waitUntil: 'load' });
    await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
    await wait(700);

    const out = await pg.evaluate((GX, GY, GZ) => {
      const T = window.__THREE, v = window.__twin, fa = v.flowAction, L = [];
      const f = x => +x.toFixed(5);
      const YAX = new T.Vector3(0, 1, 0), XAX = new T.Vector3(1, 0, 0), ZAX = new T.Vector3(0, 0, 1);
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
      const det3 = m => m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1])
        - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0])
        + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]);
      const solve = (p0, tx, ty, tz) => {
        let p = [...p0], best = null;
        for (let it = 0; it < 90; it++) {
          setP(p[0], p[1], p[2], Math.PI / 2 - p[1] - p[2]);
          const G = gp();
          const e = [G.x - tx, G.y - ty, G.z - tz];
          const err = Math.hypot(...e);
          if (!best || err < best.err) best = { err, p: [...p] };
          if (err < 1e-7) break;
          const h = 1e-4, J = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
          for (let k = 0; k < 3; k++) {
            const q = [...p]; q[k] += h;
            setP(q[0], q[1], q[2], Math.PI / 2 - q[1] - q[2]);
            const G2 = gp();
            J[0][k] = (G2.x - G.x) / h; J[1][k] = (G2.y - G.y) / h; J[2][k] = (G2.z - G.z) / h;
          }
          const D = det3(J);
          if (Math.abs(D) < 1e-12) break;
          const col = k => J.map((row, i) => row.map((val, j) => j === k ? -e[i] : val));
          const d = [det3(col(0)) / D, det3(col(1)) / D, det3(col(2)) / D];
          const s = Math.max(1, Math.abs(d[0]) / 0.25, Math.abs(d[1]) / 0.25, Math.abs(d[2]) / 0.25);
          for (let k = 0; k < 3; k++) p[k] += d[k] / s;
        }
        return best;
      };

      const STARTS = [];
      for (let j1 = -0.6; j1 < 3.8; j1 += 0.4) for (const j2 of [0.5, 1.0, 1.5]) for (const j3 of [-1.4, -0.8, -0.2, 0.4]) STARTS.push([j1, j2, j3]);

      let best = null;
      for (const s of STARTS) {
        const r = solve(s, GX, GY, GZ);
        if (r && r.err < 1e-5 && (!best || r.err < best.err)) best = r;
      }
      if (!best) { L.push('不可达'); return L.join('\n'); }
      const j5 = Math.PI / 2 - best.p[1] - best.p[2];
      L.push(`grip 目标 (${GX}, ${GY}, ${GZ})  →  { j1: ${best.p[0].toFixed(4)}, j2: ${best.p[1].toFixed(4)}, j3: ${best.p[2].toFixed(4)}, j5: ${j5.toFixed(4)} }`);
      L.push(`残差 ${(best.err * 1000).toFixed(4)} mm`);
      setP(best.p[0], best.p[1], best.p[2], j5);
      const G = gp();
      L.push(`实测 grip (${f(G.x)}, ${f(G.y)}, ${f(G.z)})`);

      // 该姿态下，机械臂所有构件与摄像头的最近距离（粗测：包围盒距离）
      const cam = [];
      v.scene.traverse(o => { if (o.isMesh && o.name === '工作台_工装67') cam.push(o); });
      const camBB = new T.Box3();
      cam.forEach(o => camBB.expandByObject(o));
      let dmin = 9, who = '';
      for (const k of ['J1', 'J2', 'J3', 'J5', 'J6']) {
        const o = fa.rigs[k];
        if (!o) continue;
        const bb = new T.Box3().setFromObject(o);
        const dx = Math.max(0, camBB.min.x - bb.max.x, bb.min.x - camBB.max.x);
        const dz = Math.max(0, camBB.min.z - bb.max.z, bb.min.z - camBB.max.z);
        const d = Math.hypot(dx, dz);
        if (d < dmin) { dmin = d; who = k; }
      }
      L.push(`该姿态下最近关节 ${who} 与摄像头包围盒水平净距 ≈ ${f(dmin)} m`);
      return L.join('\n');
    }, GX, GY, GZ);
    console.log(out);
  } catch (e) { console.error('FAIL:', e && e.message); }
  finally { try { if (b) await b.close(); } catch (e) { } try { server.close(); } catch (e) { } }
})();
