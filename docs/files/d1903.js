/* 第 118 轮 · 把传送带上的六组取放姿态整体平移到新落点（法兰中心 x/z 改、y 不变、工具竖直）
 * 输出可直接粘回 js/flowaction.js 的 { j1, j2, j3, j5 }
 * 用法：node solve_move.js            （默认 0.916 / 1.290）
 *       node solve_move.js 0.916 1.290
 */
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs'), os = require('os');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin', PORT = 9541;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.stl': 'model/stl', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d);
  });
});
const wait = ms => new Promise(r => setTimeout(r, ms));
const TX = process.argv[2] ? parseFloat(process.argv[2]) : 0.916;
const TZ = process.argv[3] ? parseFloat(process.argv[3]) : 1.290;

(async () => {
  let b = null;
  try {
    await new Promise((r, j) => { server.on('error', j); server.listen(PORT, r); });
    b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 900000, userDataDir: path.join(os.tmpdir(), 'wb_mv_' + Date.now()), args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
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
      const fl = () => { const p = new T.Vector3(); fa.rigs.J6.getWorldPosition(p); return p; };
      const det3 = m => m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1])
        - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0])
        + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]);

      const POSES = {
        'KF.beltAbove':   { j1: 0.8904, j2: 0.8278, j3: -0.3169, j5: 1.0599, Fy: 2.6980 },
        'KF.beltGrip':    { j1: 0.8904, j2: 0.9650, j3: -0.2787, j5: 0.8845, Fy: 2.4180 },
        'KF2.beltAbove':  { j1: 0.8904, j2: 0.9366, j3: -0.2802, j5: 0.9143, Fy: 2.4697 },
        'KF2.beltGrip':   { j1: 0.8856, j2: 1.0553, j3: -0.2937, j5: 0.8092, Fy: 2.2706 },
        'KF4.beltAbove4': { j1: 0.8735, j2: 0.9124, j3: -0.2210, j5: 0.8793, Fy: 2.4588 },
        'KF4.beltGrip4':  { j1: 0.8735, j2: 0.9653, j3: -0.2209, j5: 0.8265, Fy: 2.3667 },
      };

      // 校验：原姿态下法兰 y 是否与表里写的一致（防止手抄错）
      L.push('=== 原姿态实测（用于确认 Fy） ===');
      for (const [nm, p] of Object.entries(POSES)) {
        setP(p.j1, p.j2, p.j3, p.j5);
        const F = fl();
        L.push(`  ${nm.padEnd(16)} 法兰 (${f(F.x)}, ${f(F.y)}, ${f(F.z)})  表内 Fy=${p.Fy}  差 ${((F.y - p.Fy) * 1000).toFixed(1)} mm`);
      }

      const solve = (p0, tx, ty, tz) => {
        let p = [p0[0], p0[1], p0[2]];
        let best = null;
        for (let it = 0; it < 90; it++) {
          setP(p[0], p[1], p[2], Math.PI / 2 - p[1] - p[2]);
          const F = fl();
          const e = [F.x - tx, F.y - ty, F.z - tz];
          const err = Math.hypot(...e);
          if (!best || err < best.err) best = { err, p: [...p], F: [F.x, F.y, F.z] };
          if (err < 1e-7) break;
          const h = 1e-4, J = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
          for (let k = 0; k < 3; k++) {
            const q = [...p]; q[k] += h;
            setP(q[0], q[1], q[2], Math.PI / 2 - q[1] - q[2]);
            const F2 = fl();
            J[0][k] = (F2.x - F.x) / h; J[1][k] = (F2.y - F.y) / h; J[2][k] = (F2.z - F.z) / h;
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

      L.push(`\n=== 平移到 (${TX}, 原高, ${TZ}) ===`);
      const RES = {};
      for (const [nm, p] of Object.entries(POSES)) {
        // 多初值，取残差最小
        let best = null;
        for (const d1 of [-0.25, -0.12, 0, 0.12, 0.25]) {
          const r = solve([p.j1 + d1, p.j2, p.j3], TX, p.Fy, TZ);
          if (r && (!best || r.err < best.err)) best = r;
        }
        const j5 = Math.PI / 2 - best.p[1] - best.p[2];
        RES[nm] = { j1: best.p[0], j2: best.p[1], j3: best.p[2], j5 };
        L.push(`  ${nm.padEnd(16)} { j1: ${best.p[0].toFixed(5)}, j2: ${best.p[1].toFixed(5)}, j3: ${best.p[2].toFixed(5)}, j5: ${j5.toFixed(5)} },  残差 ${(best.err * 1000).toFixed(4)} mm  法兰 (${f(best.F[0])}, ${f(best.F[1])}, ${f(best.F[2])})`);
      }
      // 同时打印 grip 点（确认与落点的相对关系没变）
      L.push('\n=== 新姿态下的 grip / 吸盘点 ===');
      for (const [nm, r] of Object.entries(RES)) {
        setP(r.j1, r.j2, r.j3, r.j5);
        const G = fa.gripPoint();
        L.push(`  ${nm.padEnd(16)} grip (${f(G.x)}, ${f(G.y)}, ${f(G.z)})`);
      }
      return { txt: L.join('\n'), RES };
    }, TX, TZ);
    console.log(out.txt);
    fs.writeFileSync(path.join(__dirname, 'patch_moved.json'), JSON.stringify(out.RES, null, 2));
    console.log('\n[written] tools/qa/_scratch/round118/patch_moved.json');
  } catch (e) { console.error('FAIL:', e && e.message); }
  finally { try { if (b) await b.close(); } catch (e) { } try { server.close(); } catch (e) { } }
})();
