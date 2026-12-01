/* round119_j4.js —— 实验：把腕部绕 j4 翻转 180°，看鼓包能不能从 +x（摄像头侧）翻到 −x
 *
 * 背景：摄像头镜头支臂在 x 1.03~1.07 / y 2.585~2.79，离带面中线（0.916）只有 130 mm；
 * 腕部壳体半径约 150 mm，正对着它。若 j4 = π（并让 j5 反号、j6 补 π）能把腕部鼓包转到 −x，
 * 则所有「带面取放」姿态都能一次性脱开，且工具轴仍竖直、爪口朝向不变。
 */
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs'), os = require('os');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin', PORT = 9567;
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
    b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 900000, userDataDir: path.join(os.tmpdir(), 'wb_j4_' + Date.now()), args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
    const pg = await b.newPage();
    await pg.setViewport({ width: 900, height: 700 });
    pg.on('pageerror', e => console.log('[pageerror]', e.message));
    await pg.goto('http://127.0.0.1:' + PORT + '/index.html?v=' + Date.now(), { waitUntil: 'load' });
    await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
    await wait(800);

    const out = await pg.evaluate(() => {
      const T = window.__THREE, v = window.__twin, fa = v.flowAction, L = [];
      const f = x => +x.toFixed(4);
      const YAX = new T.Vector3(0, 1, 0), XAX = new T.Vector3(1, 0, 0), ZAX = new T.Vector3(0, 0, 1);
      const setP = (j1, j2, j3, j4, j5, j6) => {
        fa.rigs.J1.quaternion.setFromAxisAngle(YAX, j1);
        fa.rigs.J2.quaternion.setFromAxisAngle(XAX, j2);
        fa.rigs.J3.quaternion.setFromAxisAngle(XAX, j3);
        fa.rigs.J4.quaternion.setFromAxisAngle(ZAX, j4);
        fa.rigs.J5.quaternion.setFromAxisAngle(XAX, j5);
        fa.rigs.J6.quaternion.setFromAxisAngle(ZAX, j6);
        v.root.updateMatrixWorld(true);
      };
      const flange = () => { const p = new T.Vector3(); fa.rigs.J6.getWorldPosition(p); return p; };
      /* 工具轴方向：J6 原点的 −Y 方向（世界） */
      const toolDir = () => {
        const q = new T.Quaternion(); fa.rigs.J6.getWorldQuaternion(q);
        return new T.Vector3(0, -1, 0).applyQuaternion(q);
      };
      const wristX = () => {
        const o = v.root.getObjectByName('IRB_J4_WRIST');
        if (!o) return null;
        const bb = new T.Box3().setFromObject(o);
        return [bb.min.x, bb.min.y, bb.min.z, bb.max.x, bb.max.y, bb.max.z].map(f);
      };

      const base = { j1: 0.8742, j2: 0.7959, j3: -0.2599, j5: 1.0347 };

      L.push('=== A. 现状（j4 = 0） ===');
      setP(base.j1, base.j2, base.j3, 0, base.j5, base.j1);
      {
        const F = flange(), D = toolDir(), W = wristX();
        L.push(`  法兰 (${f(F.x)}, ${f(F.y)}, ${f(F.z)})   工具轴 (${f(D.x)}, ${f(D.y)}, ${f(D.z)})   腕部 AABB ${JSON.stringify(W)}`);
      }

      L.push('\n=== B. j4 = π, j5 → −j5, j6 → j1 + π ===');
      setP(base.j1, base.j2, base.j3, Math.PI, -base.j5, base.j1 + Math.PI);
      {
        const F = flange(), D = toolDir(), W = wristX();
        L.push(`  法兰 (${f(F.x)}, ${f(F.y)}, ${f(F.z)})   工具轴 (${f(D.x)}, ${f(D.y)}, ${f(D.z)})   腕部 AABB ${JSON.stringify(W)}`);
      }

      L.push('\n=== C. j4 = π，j5 扫描（找工具轴竖直） ===');
      let best = null;
      for (let k = -60; k <= 60; k++) {
        const j5 = -base.j5 + k * 0.02;
        setP(base.j1, base.j2, base.j3, Math.PI, j5, base.j1 + Math.PI);
        const D = toolDir();
        const err = Math.hypot(D.x, D.z);          // 轴竖直 → x/z 分量应为 0
        if (!best || err < best.err) best = { err, j5 };
      }
      L.push(`  最佳 j5 = ${best.j5.toFixed(4)}（原 −j5 = ${(-base.j5).toFixed(4)}），轴偏差 ${(best.err * 1000).toFixed(2)} mm/m`);
      setP(base.j1, base.j2, base.j3, Math.PI, best.j5, base.j1 + Math.PI);
      {
        const F = flange(), D = toolDir(), W = wristX();
        L.push(`  法兰 (${f(F.x)}, ${f(F.y)}, ${f(F.z)})   工具轴 (${f(D.x)}, ${f(D.y)}, ${f(D.z)})   腕部 AABB ${JSON.stringify(W)}`);
      }
      return L.join('\n');
    });

    console.log(out);
  } catch (e) { console.error('FAIL:', e && e.message); }
  finally { try { if (b) await b.close(); } catch (e) { } try { server.close(); } catch (e) { } }
})();
