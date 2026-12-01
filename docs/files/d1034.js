/* round119_branch.js —— 同一目标点的所有 IK 分支搜索
 *
 * 目的：腕壳（IRB_J4_WRIST）在 +x 侧鼓出 ~150 mm，正好撞摄像头夹紧横臂（x 0.98 起）。
 * 六轴臂对「工具竖直 + 定点」通常有肘上/肘下、肩前/肩后等多组解，不同分支下腕壳朝向不同。
 * 这里用大量初值跑牛顿法，去重后逐个报告：
 *   · 法兰残差 / 工具轴是否竖直
 *   · 腕壳 AABB 的 x 范围
 *   · 与摄像头的最近距离（全顶点）
 * 用法：node round119_branch.js 0.916 2.698 0.760
 */
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs'), os = require('os');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin', PORT = 9568;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.stl': 'model/stl', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d);
  });
});
const wait = ms => new Promise(r => setTimeout(r, ms));
const TX = parseFloat(process.argv[2] || '0.916'), TY = parseFloat(process.argv[3] || '2.698'), TZ = parseFloat(process.argv[4] || '0.760');

(async () => {
  let b = null;
  try {
    await new Promise((r, j) => { server.on('error', j); server.listen(PORT, r); });
    b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 900000, userDataDir: path.join(os.tmpdir(), 'wb_br2_' + Date.now()), args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
    const pg = await b.newPage();
    await pg.setViewport({ width: 900, height: 700 });
    pg.on('pageerror', e => console.log('[pageerror]', e.message));
    await pg.goto('http://127.0.0.1:' + PORT + '/index.html?v=' + Date.now(), { waitUntil: 'load' });
    await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
    await wait(800);

    const out = await pg.evaluate((TX, TY, TZ) => {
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
      const fl = () => { const p = new T.Vector3(); fa.rigs.J6.getWorldPosition(p); return p; };
      const det3 = m => m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1])
        - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0])
        + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]);
      const solve = (p0) => {
        let p = [...p0], best = null;
        for (let it = 0; it < 70; it++) {
          setP(p[0], p[1], p[2], Math.PI / 2 - p[1] - p[2]);
          const F = fl();
          const e = [F.x - TX, F.y - TY, F.z - TZ];
          const err = Math.hypot(...e);
          if (!best || err < best.err) best = { err, p: [...p], F: [F.x, F.y, F.z] };
          if (err < 1e-6) break;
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

      /* 摄像头三角面 */
      const camTris = [];
      v.scene.traverse(o => {
        if (!o.isMesh || o.name !== '工作台_工装67' || !o.geometry) return;
        const pos = o.geometry.attributes.position, idx = o.geometry.index, m = o.matrixWorld, p = new T.Vector3();
        const n = idx ? idx.count : pos.count;
        for (let i = 0; i < n; i += 3) {
          const a = idx ? idx.getX(i) : i, bb = idx ? idx.getX(i + 1) : i + 1, c = idx ? idx.getX(i + 2) : i + 2;
          camTris.push([p.fromBufferAttribute(pos, a).applyMatrix4(m).toArray().slice(),
                        p.fromBufferAttribute(pos, bb).applyMatrix4(m).toArray().slice(),
                        p.fromBufferAttribute(pos, c).applyMatrix4(m).toArray().slice()]);
        }
      });
      const d2seg = (p, a, b) => {
        const abx = b[0] - a[0], aby = b[1] - a[1], abz = b[2] - a[2];
        const apx = p[0] - a[0], apy = p[1] - a[1], apz = p[2] - a[2];
        const dd = abx * abx + aby * aby + abz * abz;
        let t = dd > 1e-12 ? (apx * abx + apy * aby + apz * abz) / dd : 0;
        t = Math.max(0, Math.min(1, t));
        const qx = a[0] + abx * t, qy = a[1] + aby * t, qz = a[2] + abz * t;
        return Math.hypot(p[0] - qx, p[1] - qy, p[2] - qz);
      };
      const d2tri = (p, t) => Math.min(d2seg(p, t[0], t[1]), d2seg(p, t[1], t[2]), d2seg(p, t[2], t[0]));

      /* 腕壳 AABB + 全臂与摄像头的最近距离（顶点采样） */
      const measure = () => {
        v.root.updateMatrixWorld(true);
        const w = v.root.getObjectByName('IRB_J4_WRIST');
        const bb = w ? new T.Box3().setFromObject(w) : null;
        let best = Infinity, bp = null;
        const j1n = v.root.getObjectByName('RIG_J1');
        const seen = new Set();
        j1n.traverse(o => {
          if (!o.isMesh || !o.geometry || !o.geometry.attributes.position) return;
          const nm = (o.name || '').replace(/_\d+$/, '');
          if (seen.has(nm)) return;
          seen.add(nm);
          const pos = o.geometry.attributes.position, m = o.matrixWorld, p = new T.Vector3();
          const stride = Math.max(1, Math.floor(pos.count / 260));
          for (let i = 0; i < pos.count; i += stride) {
            p.fromBufferAttribute(pos, i).applyMatrix4(m);
            for (let k = 0; k < camTris.length; k++) {
              const d = d2tri([p.x, p.y, p.z], camTris[k]);
              if (d < best) { best = d; bp = [p.x, p.y, p.z]; }
            }
          }
        });
        return { wrist: bb ? [bb.min.x, bb.max.x].map(f) : null, d: +(best * 1000).toFixed(1), at: bp ? bp.map(f) : null };
      };

      const sols = [];
      for (const j1 of [0.3, 0.6, 0.87, 1.1, 1.5, 2.0, 2.6]) {
        for (let j2 = -0.6; j2 <= 1.7; j2 += 0.25) {
          for (let j3 = -1.6; j3 <= 1.6; j3 += 0.25) {
            const r = solve([j1, j2, j3]);
            if (!r || r.err > 5e-4) continue;
            const key = [r.p[0], r.p[1], r.p[2]].map(x => x.toFixed(2)).join(',');
            if (sols.some(s => s.key === key)) continue;
            sols.push({ key, j: r.p.map(f), j5: f(Math.PI / 2 - r.p[1] - r.p[2]), err: +(r.err * 1000).toFixed(4) });
          }
        }
      }
      L.push(`目标 (${TX}, ${TY}, ${TZ}) 收敛分支 ${sols.length} 组：`);
      for (const s of sols.slice(0, 14)) {
        setP(s.j[0], s.j[1], s.j[2], s.j5);
        const m = measure();
        L.push(`  j1=${String(s.j[0]).padStart(7)} j2=${String(s.j[1]).padStart(7)} j3=${String(s.j[2]).padStart(7)} j5=${String(s.j5).padStart(7)}  腕壳x ${JSON.stringify(m.wrist)}  最近 ${String(m.d).padStart(7)} mm @${JSON.stringify(m.at)}`);
      }
      return L.join('\n');
    }, TX, TY, TZ);

    console.log(out);
  } catch (e) { console.error('FAIL:', e && e.message); }
  finally { try { if (b) await b.close(); } catch (e) { } try { server.close(); } catch (e) { } }
})();
