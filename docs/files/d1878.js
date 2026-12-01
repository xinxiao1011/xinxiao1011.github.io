/* 第 118 轮 · 把「传送带上的取放点」从摄像头正下方 (z 0.760) 挪到碰撞块方形区域 (z 1.5135)
 *
 * 用途：给定目标 (x, z) 与「原姿态下的 grip 高度」，用牛顿法解 j1/j2/j3（j5 由垂直约束派生），
 *       让 gripPoint 精确落到目标点；同时打印机器人根位置与可达半径，判断物理可行性。
 *
 * 用法：node solve_belt.js            只探查（当前姿态的 grip 点 / 根位置 / 目标距离）
 *       node solve_belt.js 0.916 1.5135
 */
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs'), os = require('os');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin', PORT = 9538;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.stl': 'model/stl', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d);
  });
});
const wait = ms => new Promise(r => setTimeout(r, ms));
const TX = process.argv[2] ? parseFloat(process.argv[2]) : null;
const TZ = process.argv[3] ? parseFloat(process.argv[3]) : null;

(async () => {
  let b = null;
  try {
    await new Promise((r, j) => { server.on('error', j); server.listen(PORT, r); });
    b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 900000, userDataDir: path.join(os.tmpdir(), 'wb_sb_' + Date.now()), args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
    const pg = await b.newPage();
    await pg.setViewport({ width: 900, height: 700 });
    pg.on('pageerror', e => console.log('[pageerror]', e.message));
    await pg.goto('http://127.0.0.1:' + PORT + '/index.html?v=' + Date.now(), { waitUntil: 'load' });
    await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
    await wait(700);

    const out = await pg.evaluate((TX, TZ) => {
      const T = window.__THREE, v = window.__twin, fa = v.flowAction, L = [];
      const f = x => +x.toFixed(4);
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
      const fl = () => { const p = new T.Vector3(); fa.rigs.J6.getWorldPosition(p); return p; };

      // 机器人根部（J1 的世界位置）
      const j1p = new T.Vector3(); fa.rigs.J1.getWorldPosition(j1p);
      // 大臂根部（J2）—— 真正的臂展起点
      const j2p = new T.Vector3(); fa.rigs.J2.getWorldPosition(j2p);

      const POSES = {
        'KF.beltAbove':  { j1: 0.8904, j2: 0.8278, j3: -0.3169, j5: 1.0599 },
        'KF.beltGrip':   { j1: 0.8904, j2: 0.9650, j3: -0.2787, j5: 0.8845 },
        'KF2.beltAbove': { j1: 0.8904, j2: 0.9366, j3: -0.2802, j5: 0.9143 },
        'KF2.beltGrip':  { j1: 0.8856, j2: 1.0553, j3: -0.2937, j5: 0.8092 },
        'KF4.beltAbove4':{ j1: 0.8735, j2: 0.9124, j3: -0.2210, j5: 0.8793 },
        'KF4.beltGrip4': { j1: 0.8735, j2: 0.9653, j3: -0.2209, j5: 0.8265 },
      };

      L.push(`J1 世界 ${f(j1p.x)},${f(j1p.y)},${f(j1p.z)}   J2 世界 ${f(j2p.x)},${f(j2p.y)},${f(j2p.z)}`);
      L.push('姿态 → 法兰中心 / gripPoint / 距 J2 水平距离：');
      const info = {};
      for (const [nm, p] of Object.entries(POSES)) {
        setP(p.j1, p.j2, p.j3, p.j5);
        const F = fl(), G = gp();
        const dh = Math.hypot(F.x - j2p.x, F.z - j2p.z);
        L.push(`  ${nm.padEnd(16)} 法兰 ${f(F.x)},${f(F.y)},${f(F.z)}   grip ${f(G.x)},${f(G.y)},${f(G.z)}   |XZ−J2| ${f(dh)}   j5校验 ${f(Math.PI / 2 - p.j2 - p.j3)} vs ${p.j5}`);
        info[nm] = { F: [F.x, F.y, F.z], G: [G.x, G.y, G.z] };
      }

      // —— 求解：目标 gripPoint (TX, TY, TZ)，TY 保持原姿态的 grip 高度
      if (TX === null) return L.join('\n');
      const solve = (p0, tx, ty, tz) => {
        let p = [...p0];
        for (let it = 0; it < 60; it++) {
          setP(p[0], p[1], p[2], Math.PI / 2 - p[1] - p[2]);
          const G = gp();
          const ex = G.x - tx, ey = G.y - ty, ez = G.z - tz;
          if (Math.hypot(ex, ey, ez) < 1e-7) break;
          const h = 1e-4, J = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
          for (let k = 0; k < 3; k++) {
            const q = [...p]; q[k] += h;
            setP(q[0], q[1], q[2], Math.PI / 2 - q[1] - q[2]);
            const G2 = gp();
            J[0][k] = (G2.x - G.x) / h; J[1][k] = (G2.y - G.y) / h; J[2][k] = (G2.z - G.z) / h;
          }
          // 解 3x3 J·d = -e（克拉默法则）
          const det = (m) => m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1])
            - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0])
            + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]);
          const D = det(J);
          if (Math.abs(D) < 1e-12) break;
          const rhs = [-ex, -ey, -ez];
          const col = (k) => J.map((row, i) => row.map((val, j) => j === k ? rhs[i] : val));
          const d = [det(col(0)) / D, det(col(1)) / D, det(col(2)) / D];
          const s = Math.max(1, Math.abs(d[0]) / 0.3, Math.abs(d[1]) / 0.3, Math.abs(d[2]) / 0.3);
          for (let k = 0; k < 3; k++) p[k] += d[k] / s;
        }
        setP(p[0], p[1], p[2], Math.PI / 2 - p[1] - p[2]);
        const G = gp();
        return { p, G, err: Math.hypot(G.x - tx, G.y - ty, G.z - tz) };
      };

      L.push(`\n=== 目标 gripPoint (${TX}, 原高度, ${TZ}) ===`);
      for (const [nm, p] of Object.entries(POSES)) {
        const G0 = info[nm].G;
        const r = solve([p.j1, p.j2, p.j3], TX, G0[1], TZ);
        const F = fl();
        L.push(`  ${nm.padEnd(16)} → j1=${f(r.p[0])} j2=${f(r.p[1])} j3=${f(r.p[2])} j5=${f(Math.PI / 2 - r.p[1] - r.p[2])}  残差 ${(r.err * 1000).toFixed(3)} mm  法兰 y=${f(F.y)}  |XZ−J2| ${f(Math.hypot(F.x - j2p.x, F.z - j2p.z))}`);
      }
      return L.join('\n');
    }, TX, TZ);
    console.log(out);
  } catch (e) { console.error('FAIL:', e && e.message); }
  finally { try { if (b) await b.close(); } catch (e) { } try { server.close(); } catch (e) { } }
})();
