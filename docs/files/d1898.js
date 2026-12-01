/* 第 118 轮 · 重解流程八的三个放盒姿态（beltHigh8 / beltDrop8 / beltSeat8）
 * 落点从 (0.961, 0.760) 平移到 (0.916, 1.290)，保持爪口高度、工具竖直
 */
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs'), os = require('os');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin', PORT = 9543;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.stl': 'model/stl', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d);
  });
});
const wait = ms => new Promise(r => setTimeout(r, ms));
const TX = 0.916, TZ = 1.290;

(async () => {
  let b = null;
  try {
    await new Promise((r, j) => { server.on('error', j); server.listen(PORT, r); });
    b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 900000, userDataDir: path.join(os.tmpdir(), 'wb_k8_' + Date.now()), args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
    const pg = await b.newPage();
    await pg.setViewport({ width: 900, height: 700 });
    pg.on('pageerror', e => console.log('[pageerror]', e.message));
    await pg.goto('http://127.0.0.1:' + PORT + '/index.html?v=' + Date.now(), { waitUntil: 'load' });
    await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
    await wait(700);

    const out = await pg.evaluate((TX, TZ) => {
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

      const POSES = {
        'KF8.beltHigh8': { j1: 0.8904, j2: 0.8858, j3: -0.2901, j5: 0.9750 },
        'KF8.beltDrop8': { j1: 0.8904, j2: 0.9263, j3: -0.2814, j5: 0.9258 },
        'KF8.beltSeat8': { j1: 0.8904, j2: 0.9644, j3: -0.2787, j5: 0.8850 },
      };
      L.push('=== 原姿态实测爪口 ===');
      const G0 = {};
      for (const [nm, p] of Object.entries(POSES)) {
        setP(p.j1, p.j2, p.j3, p.j5);
        const G = gp();
        G0[nm] = [G.x, G.y, G.z];
        L.push(`  ${nm.padEnd(16)} 爪口 (${f(G.x)}, ${f(G.y)}, ${f(G.z)})   j5校验 ${f(Math.PI / 2 - p.j2 - p.j3)} vs ${p.j5}`);
      }

      const solve = (p0, tx, ty, tz) => {
        let p = [...p0], best = null;
        for (let it = 0; it < 90; it++) {
          setP(p[0], p[1], p[2], Math.PI / 2 - p[1] - p[2]);
          const G = gp();
          const e = [G.x - tx, G.y - ty, G.z - tz];
          const err = Math.hypot(...e);
          if (!best || err < best.err) best = { err, p: [...p], G: [G.x, G.y, G.z] };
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

      L.push(`\n=== 平移到 (${TX}, 原爪口高, ${TZ}) ===`);
      const RES = {};
      for (const [nm, p] of Object.entries(POSES)) {
        let best = null;
        for (const d1 of [-0.3, -0.15, 0, 0.15, 0.3]) {
          const r = solve([p.j1 + d1, p.j2, p.j3], TX, G0[nm][1], TZ);
          if (r && (!best || r.err < best.err)) best = r;
        }
        const j5 = Math.PI / 2 - best.p[1] - best.p[2];
        RES[nm.split('.')[1]] = { j1: best.p[0], j2: best.p[1], j3: best.p[2], j5 };
        L.push(`  ${nm.padEnd(16)} { j1: ${best.p[0].toFixed(4)}, j2: ${best.p[1].toFixed(4)}, j3: ${best.p[2].toFixed(4)}, j5: ${j5.toFixed(4)} }, 残差 ${(best.err * 1000).toFixed(4)} mm  爪口 (${f(best.G[0])}, ${f(best.G[1])}, ${f(best.G[2])})`);
      }
      return { txt: L.join('\n'), RES };
    }, TX, TZ);
    console.log(out.txt);
    fs.writeFileSync(path.join(__dirname, 'patch_kf8.json'), JSON.stringify(out.RES, null, 2));
    console.log('[written] patch_kf8.json');
  } catch (e) { console.error('FAIL:', e && e.message); }
  finally { try { if (b) await b.close(); } catch (e) { } try { server.close(); } catch (e) { } }
})();
