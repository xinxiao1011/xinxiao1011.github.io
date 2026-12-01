/* 第 117 轮 · 「Above」姿态抬升解算：保持法兰中心 x/z 不变，y 抬高 Δ，重解 j1/j2/j3（j5 由 j2+j3 派生）
 * 用法：node solve_lift.js 流程 段 抬高mm
 * 输出：可直接粘回 js/flowaction.js 的 { j1, j2, j3, j5 }
 */
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs'), os = require('os');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin', PORT = 9537;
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
    b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 900000, userDataDir: path.join(os.tmpdir(), 'wb_sl_' + Date.now()), args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
    const pg = await b.newPage();
    await pg.setViewport({ width: 900, height: 700 });
    pg.on('pageerror', e => console.log('[pageerror]', e.message));
    await pg.goto('http://127.0.0.1:' + PORT + '/index.html?v=' + Date.now(), { waitUntil: 'load' });
    await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
    await wait(700);
    await pg.evaluate(() => {
      const T = window.__THREE, v = window.__twin, fa = v.flowAction;
      const YAX = new T.Vector3(0, 1, 0), XAX = new T.Vector3(1, 0, 0), ZAX = new T.Vector3(0, 0, 1);
      const W = window.__SL = {};
      W.setP = (j1, j2, j3) => {
        fa.rigs.J1.quaternion.setFromAxisAngle(YAX, j1);
        fa.rigs.J2.quaternion.setFromAxisAngle(XAX, j2);
        fa.rigs.J3.quaternion.setFromAxisAngle(XAX, j3);
        fa.rigs.J5.quaternion.setFromAxisAngle(XAX, Math.PI / 2 - j2 - j3);
        fa.rigs.J4.quaternion.setFromAxisAngle(ZAX, 0);
        fa.rigs.J6.quaternion.setFromAxisAngle(ZAX, j1);
        v.root.updateMatrixWorld(true);
      };
      W.flange = () => { const p = new T.Vector3(); fa.rigs.J6.getWorldPosition(p); return p; };
      W.angle = (node, axis) => {
        const q = node.quaternion; const s = Math.sign(q.x * axis.x + q.y * axis.y + q.z * axis.z) || 1;
        return 2 * Math.atan2(s * Math.abs(q.x * axis.x + q.y * axis.y + q.z * axis.z), q.w);
      };
      /* 3x3 牛顿：解 (j1,j2,j3) 使法兰中心到位 */
      W.solve = (j1, j2, j3, tx, ty, tz) => {
        let p = [j1, j2, j3];
        for (let it = 0; it < 40; it++) {
          W.setP(p[0], p[1], p[2]);
          const f = W.flange();
          const ex = f.x - tx, ey = f.y - ty, ez = f.z - tz;
          if (Math.hypot(ex, ey, ez) < 1e-6) break;
          const h = 1e-4, J = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
          for (let k = 0; k < 3; k++) {
            const q = p.slice(); q[k] += h;
            W.setP(q[0], q[1], q[2]);
            const g = W.flange();
            J[0][k] = (g.x - f.x) / h; J[1][k] = (g.y - f.y) / h; J[2][k] = (g.z - f.z) / h;
          }
          // 解 J * d = -e
          const M = [[J[0][0], J[0][1], J[0][2], -ex], [J[1][0], J[1][1], J[1][2], -ey], [J[2][0], J[2][1], J[2][2], -ez]];
          for (let c = 0; c < 3; c++) {
            let piv = c;
            for (let r = c + 1; r < 3; r++) if (Math.abs(M[r][c]) > Math.abs(M[piv][c])) piv = r;
            if (Math.abs(M[piv][c]) < 1e-12) return null;
            [M[c], M[piv]] = [M[piv], M[c]];
            for (let r = 0; r < 3; r++) { if (r === c) continue; const k2 = M[r][c] / M[c][c]; for (let j = c; j < 4; j++) M[r][j] -= k2 * M[c][j]; }
          }
          const d = [M[0][3] / M[0][0], M[1][3] / M[1][1], M[2][3] / M[2][2]];
          p = [p[0] + d[0], p[1] + d[1], p[2] + d[2]];
        }
        W.setP(p[0], p[1], p[2]);
        const f = W.flange();
        return { p, err: Math.hypot(f.x - tx, f.y - ty, f.z - tz) };
      };
    });

    // 参数：stage seg 抬高mm  [附：额外要打印的位姿]
    const args = process.argv.slice(2).map(Number);
    const STAGE = args[0], SEG = args[1], LIFT = args[2];
    const out = await pg.evaluate((STAGE, SEG, LIFT) => {
      const W = window.__SL, fa = window.__twin.flowAction, v = window.__twin;
      const L = [];
      const f = (x, n = 5) => +x.toFixed(n);
      // 走到该段末尾，拿到目标姿态
      fa.trigger(); fa.stage = STAGE - 1;
      let g = 0;
      while (fa.active && fa.seg < SEG && g++ < 30000) fa.update(1 / 60);
      g = 0;
      while (fa.active && fa.seg === SEG && fa.t < 1e9 && g++ < 30000) {
        const seg = window.__twin.flowAction;
        seg.update(1 / 240);
        if (seg.seg !== SEG) break;
      }
      fa.paused = true;
      const r = fa.rigs;
      const j1 = W.angle(r.J1, new window.__THREE.Vector3(0, 1, 0));
      const j2 = W.angle(r.J2, new window.__THREE.Vector3(1, 0, 0));
      const j3 = W.angle(r.J3, new window.__THREE.Vector3(1, 0, 0));
      const j5 = W.angle(r.J5, new window.__THREE.Vector3(1, 0, 0));
      W.setP(j1, j2, j3);
      const p0 = W.flange();
      L.push(`原姿态 j1=${f(j1)} j2=${f(j2)} j3=${f(j3)} j5=${f(j5)}  法兰 (${f(p0.x, 4)}, ${f(p0.y, 4)}, ${f(p0.z, 4)})`);
      const up = LIFT / 418.9;              // mm → 世界单位
      const s = W.solve(j1, j2, j3, p0.x, p0.y + up, p0.z);
      if (!s) return L.concat('求解失败').join('\n');
      const [n1, n2, n3] = s.p;
      const n5 = Math.PI / 2 - n2 - n3;
      W.setP(n1, n2, n3);
      const p1 = W.flange();
      L.push(`抬升 ${LIFT}mm 后 j1=${f(n1)} j2=${f(n2)} j3=${f(n3)} j5=${f(n5)}  残差 ${f(s.err * 418.9, 3)} mm`);
      L.push(`新法兰 (${f(p1.x, 4)}, ${f(p1.y, 4)}, ${f(p1.z, 4)})   Δy=${f((p1.y - p0.y) * 418.9, 2)} mm`);
      L.push(`粘贴用：{ j1: ${f(n1, 4)}, j2: ${f(n2, 4)}, j3: ${f(n3, 4)}, j5: ${f(n5, 4)} },`);
      return L.join('\n');
    }, STAGE, SEG, LIFT);
    console.log(out);
  } catch (e) { console.error('FAIL:', e && e.stack || e); }
  finally { try { if (b) await b.close(); } catch (e) { } try { server.close(); } catch (e) { } }
})();
