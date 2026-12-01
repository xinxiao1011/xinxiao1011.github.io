/* round119_wrist.js —— 在 beltAbove 姿态下，找出「哪一个臂件」伸到了摄像头支架那片区域
 *
 * 做法：把机械臂摆到 KF.beltAbove，逐个臂件算世界 AABB；
 * 再对每个臂件取顶点，统计落在「摄像头实体附近」(x 1.00~1.25 / y 2.6~2.95 / z 0.65~0.85) 的点，
 * 打印每个件的最近点与该区域内的点数。这样能直接看出是腕部、掌、还是爪指。
 */
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs'), os = require('os');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin', PORT = 9563;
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
    b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 900000, userDataDir: path.join(os.tmpdir(), 'wb_w119_' + Date.now()), args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
    const pg = await b.newPage();
    await pg.setViewport({ width: 1000, height: 800 });
    pg.on('pageerror', e => console.log('[pageerror]', e.message));
    await pg.goto('http://127.0.0.1:' + PORT + '/index.html?v=' + Date.now(), { waitUntil: 'load' });
    await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
    await wait(900);

    const out = await pg.evaluate(() => {
      const T = window.__THREE, v = window.__twin, fa = v.flowAction, L = [];
      const f = x => +x.toFixed(4);

      /* 摆到 beltAbove */
      const pose = { j1: 0.8742, j2: 0.7959, j3: -0.2599, j5: 1.0347 };
      const YAX = new T.Vector3(0, 1, 0), XAX = new T.Vector3(1, 0, 0), ZAX = new T.Vector3(0, 0, 1);
      fa.rigs.J1.quaternion.setFromAxisAngle(YAX, pose.j1);
      fa.rigs.J2.quaternion.setFromAxisAngle(XAX, pose.j2);
      fa.rigs.J3.quaternion.setFromAxisAngle(XAX, pose.j3);
      fa.rigs.J5.quaternion.setFromAxisAngle(XAX, pose.j5);
      fa.rigs.J4.quaternion.setFromAxisAngle(ZAX, 0);
      fa.rigs.J6.quaternion.setFromAxisAngle(ZAX, pose.j1);
      v.root.updateMatrixWorld(true);

      /* 摄像头三角面（世界） */
      const camTris = [];
      v.scene.traverse(o => {
        if (!o.isMesh || o.name !== '工作台_工装67' || !o.geometry) return;
        const pos = o.geometry.attributes.position, idx = o.geometry.index, m = o.matrixWorld, p = new T.Vector3();
        const n = idx ? idx.count : pos.count;
        for (let i = 0; i < n; i += 3) {
          const a = idx ? idx.getX(i) : i, bb = idx ? idx.getX(i + 1) : i + 1, c = idx ? idx.getX(i + 2) : i + 2;
          camTris.push([
            p.fromBufferAttribute(pos, a).applyMatrix4(m).toArray(),
            p.fromBufferAttribute(pos, bb).applyMatrix4(m).toArray(),
            p.fromBufferAttribute(pos, c).applyMatrix4(m).toArray(),
          ]);
        }
      });
      L.push('摄像头三角面 ' + camTris.length);

      /* 点—三角面最短距离 */
      const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
      const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
      const len = a => Math.hypot(a[0], a[1], a[2]);
      const closestOnTri = (p, t) => {
        const [a, b, c] = t;
        const ab = sub(b, a), ac = sub(c, a), ap = sub(p, a);
        const d1 = dot(ab, ap), d2 = dot(ac, ap);
        if (d1 <= 0 && d2 <= 0) return a;
        const bp = sub(p, b), d3 = dot(ab, bp), d4 = dot(ac, bp);
        if (d3 >= 0 && d4 <= d3) return b;
        const vc = d1 * d4 - d3 * d2;
        if (vc <= 0 && d1 >= 0 && d3 <= 0) { const u = d1 / (d1 - d3); return [a[0] + u * ab[0], a[1] + u * ab[1], a[2] + u * ab[2]]; }
        const cp = sub(p, c), d5 = dot(ab, cp), d6 = dot(ac, cp);
        if (d6 >= 0 && d5 <= d6) return c;
        const vb = d5 * d2 - d1 * d6;
        if (vb <= 0 && d2 >= 0 && d6 <= 0) { const w = d2 / (d2 - d6); return [a[0] + w * ac[0], a[1] + w * ac[1], a[2] + w * ac[2]]; }
        const va = d3 * d6 - d5 * d4;
        if (va <= 0 && (d4 - d3) >= 0 && (d5 - d6) >= 0) {
          const w = (d4 - d3) / ((d4 - d3) + (d5 - d6));
          return [b[0] + w * (c[0] - b[0]), b[1] + w * (c[1] - b[1]), b[2] + w * (c[2] - b[2])];
        }
        const den = 1 / (va + vb + vc), vv = vb * den, ww = vc * den;
        return [a[0] + ab[0] * vv + ac[0] * ww, a[1] + ab[1] * vv + ac[1] * ww, a[2] + ab[2] * vv + ac[2] * ww];
      };

      /* 逐个臂件：AABB + 与摄像头的最小距离 */
      const rows = [];
      const seen = new Set();
      v.root.traverse(o => {
        if (!o.isMesh || !o.geometry || !o.geometry.attributes.position) return;
        const nm = (o.name || '').replace(/_\d+$/, '');
        if (!/J[1-6]|腕|掌|爪|包夹|FLANGE|法兰/i.test(nm) && !/^RIG_/.test(nm)) return;
        if (seen.has(nm)) return;
        seen.add(nm);
        const pos = o.geometry.attributes.position, m = o.matrixWorld, p = new T.Vector3();
        const bb = new T.Box3();
        let best = Infinity, bp = null;
        const stride = Math.max(1, Math.floor(pos.count / 300));
        for (let i = 0; i < pos.count; i += stride) {
          p.fromBufferAttribute(pos, i).applyMatrix4(m);
          bb.expandByPoint(p);
          for (let k = 0; k < camTris.length; k++) {
            const q = closestOnTri([p.x, p.y, p.z], camTris[k]);
            const d = len([p.x - q[0], p.y - q[1], p.z - q[2]]);
            if (d < best) { best = d; bp = [p.x, p.y, p.z]; }
          }
        }
        rows.push({ nm, d: +(best * 1000).toFixed(1), p: bp ? bp.map(f) : null, bb: [bb.min.x, bb.min.y, bb.min.z, bb.max.x, bb.max.y, bb.max.z].map(f) });
      });
      rows.sort((a, b) => a.d - b.d);
      L.push('=== 臂件与摄像头（工装67）最近距离（mm） ===');
      for (const r of rows.slice(0, 12)) L.push(`  ${String(r.d).padStart(7)} mm  ${r.nm.padEnd(26)}  最近点 ${JSON.stringify(r.p)}   AABB ${JSON.stringify(r.bb)}`);
      return L.join('\n');
    });

    console.log(out);
  } catch (e) { console.error('FAIL:', e && e.message); }
  finally { try { if (b) await b.close(); } catch (e) { } try { server.close(); } catch (e) { } }
})();
