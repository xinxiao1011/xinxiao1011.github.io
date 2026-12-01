/* audit120_valve.js —— 点胶阀被带走后的穿模审计
 * 阀相对 J6 是刚性的（attach 保值姿），所以只要在流程三每条线段上采样姿态，
 * 把阀的顶点变换过去，量它到「场景静态三角面（不含阀组、不含臂）」的最短距离。
 * 做法：静态三角面建 5 cm 空间格 → 阀顶点逐点查相邻格 → 点-三角精确距离。
 */
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs'), os = require('os');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin', PORT = 9611;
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
    b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 1800000, userDataDir: path.join(os.tmpdir(), 'wb_av_' + Date.now()), args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
    const pg = await b.newPage(); await pg.setViewport({ width: 800, height: 600 });
    pg.on('pageerror', e => console.log('[pageerror]', e.message));
    await pg.goto('http://127.0.0.1:' + PORT + '/index.html?v=' + Date.now(), { waitUntil: 'load' });
    await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
    await wait(1000);

    const out = await pg.evaluate(() => {
      const T = window.__THREE, v = window.__twin, fa = v.flowAction;
      const MM = 1 / 0.00238555;
      const YAX = new T.Vector3(0, 1, 0), XAX = new T.Vector3(1, 0, 0), ZAX = new T.Vector3(0, 0, 1);
      const setP = p => {
        fa.rigs.J1.quaternion.setFromAxisAngle(YAX, p[0]);
        fa.rigs.J2.quaternion.setFromAxisAngle(XAX, p[1]);
        fa.rigs.J3.quaternion.setFromAxisAngle(XAX, p[2]);
        fa.rigs.J4.quaternion.setFromAxisAngle(ZAX, 0);
        fa.rigs.J5.quaternion.setFromAxisAngle(XAX, Math.PI / 2 - p[1] - p[2]);
        fa.rigs.J6.quaternion.setFromAxisAngle(ZAX, p[0]);
        v.root.updateMatrixWorld(true);
      };
      const vg = fa.valve;
      const inArm = o => { let q = o; while (q) { if (/^RIG_/.test(q.name || '')) return true; q = q.parent; } return false; };
      const isValve = o => { let q = o; while (q) { if (q === vg) return true; q = q.parent; } return false; };

      /* ---- 静态三角面索引 ---- */
      const CELL = 0.05, grid = new Map();
      const kOf = (x, y, z) => Math.floor(x / CELL) + '_' + Math.floor(y / CELL) + '_' + Math.floor(z / CELL);
      let triCount = 0;
      const a = new T.Vector3(), bb = new T.Vector3(), c = new T.Vector3();
      v.scene.traverse(o => {
        if (!o.isMesh || !o.geometry || !o.visible) return;
        if (inArm(o) || isValve(o)) return;
        const g = o.geometry, pa = g.attributes && g.attributes.position;
        if (!pa) return;
        const idx = g.index ? g.index.array : null;
        const m = o.matrixWorld;
        const n = idx ? idx.length : pa.count;
        for (let i = 0; i < n; i += 3) {
          const i0 = idx ? idx[i] : i, i1 = idx ? idx[i + 1] : i + 1, i2 = idx ? idx[i + 2] : i + 2;
          a.fromBufferAttribute(pa, i0).applyMatrix4(m);
          bb.fromBufferAttribute(pa, i1).applyMatrix4(m);
          c.fromBufferAttribute(pa, i2).applyMatrix4(m);
          const cx = (a.x + bb.x + c.x) / 3, cy = (a.y + bb.y + c.y) / 3, cz = (a.z + bb.z + c.z) / 3;
          // 只收工位高度带、工位附近的三角面（远处地面/围板与阀无关，且会让格子爆掉）
          if (cy < 1.55 || cy > 3.05 || cx < -1.35 || cx > 1.75 || cz < -0.75 || cz > 1.55) continue;
          const spanX = Math.max(a.x, bb.x, c.x) - Math.min(a.x, bb.x, c.x);
          const spanY = Math.max(a.y, bb.y, c.y) - Math.min(a.y, bb.y, c.y);
          const spanZ = Math.max(a.z, bb.z, c.z) - Math.min(a.z, bb.z, c.z);
          const rec = [a.x, a.y, a.z, bb.x, bb.y, bb.z, c.x, c.y, c.z, cx, cy, cz, o.name || ''];
          const big = Math.max(spanX, spanY, spanZ) > 0.30;
          if (big) {
            const k = kOf(cx, cy, cz);
            let arr = grid.get(k); if (!arr) { arr = []; grid.set(k, arr); }
            for (const v of rec) arr.push(v);
          } else {
            const i0 = Math.floor(Math.min(a.x, bb.x, c.x) / CELL), i1 = Math.floor(Math.max(a.x, bb.x, c.x) / CELL);
            const j0 = Math.floor(Math.min(a.y, bb.y, c.y) / CELL), j1 = Math.floor(Math.max(a.y, bb.y, c.y) / CELL);
            const k0 = Math.floor(Math.min(a.z, bb.z, c.z) / CELL), k1 = Math.floor(Math.max(a.z, bb.z, c.z) / CELL);
            for (let ii = i0; ii <= i1; ii++) for (let jj = j0; jj <= j1; jj++) for (let kk = k0; kk <= k1; kk++) {
              const k = ii + '_' + jj + '_' + kk;
              let arr = grid.get(k); if (!arr) { arr = []; grid.set(k, arr); }
              for (const v of rec) arr.push(v);
            }
          }
          triCount++;
        }
      });

      /* 点-三角距离 */
      const d2tri = (px, py, pz, ax, ay, az, bx, by, bz, cx, cy, cz) => {
        const ux = bx - ax, uy = by - ay, uz = bz - az, vx = cx - ax, vy = cy - ay, vz = cz - az;
        const wx = px - ax, wy = py - ay, wz = pz - az;
        const uu = ux * ux + uy * uy + uz * uz, uv = ux * vx + uy * vy + uz * vz, vv = vx * vx + vy * vy + vz * vz;
        const wu = wx * ux + wy * uy + wz * uz, wv = wx * vx + wy * vy + wz * vz;
        const D = uu * vv - uv * uv;
        let s, t;
        if (D < 1e-14) { s = 0; t = 0; }
        else {
          s = (uv * wv - vv * wu) / D; t = (uu * wv - uv * wu) / D;
          if (s < 0) s = 0; if (t < 0) t = 0;
          if (s + t > 1) { const k = 1 / (s + t); s *= k; t *= k; }
        }
        const qx = ax + s * ux + t * vx, qy = ay + s * uy + t * vy, qz = az + s * uz + t * vz;
        return Math.hypot(px - qx, py - qy, pz - qz);
      };

      /* ---- 阀顶点（相对 J6） ---- */
      setP([-0.1701, 0.7099, 0.4231]);
      const vLocal = [];
      vg.updateMatrixWorld(true);
      const inv = new T.Matrix4().copy(fa.rigs.J6.matrixWorld).invert();
      const p = new T.Vector3();
      vg.traverse(o => {
        if (!o.isMesh || !o.geometry || !o.geometry.attributes) return;
        const pa = o.geometry.attributes.position;
        for (let i = 0; i < pa.count; i += 2) {           // 隔点采样，够用
          p.fromBufferAttribute(pa, i).applyMatrix4(o.matrixWorld).applyMatrix4(inv);
          vLocal.push(p.x, p.y, p.z);
        }
      });

      /* ---- 流程三姿态序列（含段间插值） ---- */
      const SEQ = [
        [-0.1701, 0.5864, 0.4293], [-0.1701, 0.7099, 0.4231], [-0.1701, 0.5864, 0.4293],
        [1.3544, 0.3774, 0.5562], [1.3740, 0.4294, 0.6046], [1.3836, 0.4642, 0.5450],
        [1.3359, 0.4716, 0.5322], [1.3240, 0.4372, 0.5914], [1.3740, 0.4294, 0.6046],
        [1.3544, 0.3774, 0.5562], [-0.1701, 0.5864, 0.4293], [-0.1701, 0.7099, 0.4231],
        [-0.1701, 0.5864, 0.4293],
      ];
      let best = { d: Infinity };
      const j6 = new T.Vector3();
      for (let s = 0; s < SEQ.length - 1; s++) {
        const A = SEQ[s], B = SEQ[s + 1];
        for (let it = 0; it <= 8; it++) {
          const u = it / 8;
          setP([A[0] + (B[0] - A[0]) * u, A[1] + (B[1] - A[1]) * u, A[2] + (B[2] - A[2]) * u]);
          j6.set(0, 0, 0).applyMatrix4(fa.rigs.J6.matrixWorld);
          const m = fa.rigs.J6.matrixWorld;
          for (let i = 0; i < vLocal.length; i += 3) {
            p.set(vLocal[i], vLocal[i + 1], vLocal[i + 2]).applyMatrix4(m);
            const bx0 = Math.floor(p.x / CELL), by0 = Math.floor(p.y / CELL), bz0 = Math.floor(p.z / CELL);
            let arr = null;
            for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) {
              const a2 = grid.get((bx0 + dx) + '_' + (by0 + dy) + '_' + (bz0 + dz));
              if (!a2) continue;
              for (let j = 0; j < a2.length; j += 13) {
                const d = d2tri(p.x, p.y, p.z, a2[j], a2[j + 1], a2[j + 2], a2[j + 3], a2[j + 4], a2[j + 5], a2[j + 6], a2[j + 7], a2[j + 8]);
                if (d < best.d) best = { d, seg: s, u: +u.toFixed(2), at: [+p.x.toFixed(4), +p.y.toFixed(4), +p.z.toFixed(4)], part: a2[j + 12], j6: [+j6.x.toFixed(4), +j6.y.toFixed(4), +j6.z.toFixed(4)] };
              }
            }
            if (false) for (let j = 0; j < 0; j += 13) {
              const d = d2tri(p.x, p.y, p.z, arr[j], arr[j + 1], arr[j + 2], arr[j + 3], arr[j + 4], arr[j + 5], arr[j + 6], arr[j + 7], arr[j + 8]);
              if (d < best.d) best = { d, seg: s, u: +u.toFixed(2), at: [+p.x.toFixed(4), +p.y.toFixed(4), +p.z.toFixed(4)], part: arr[j + 12], j6: [+j6.x.toFixed(4), +j6.y.toFixed(4), +j6.z.toFixed(4)] };
            }
          }
        }
      }
      return { trisIndexed: triCount, valveVerts: vLocal.length / 3, cells: grid.size, minGapMM: +(best.d * MM).toFixed(2), best };
    });
    console.log(JSON.stringify(out, null, 1));
  } catch (e) { console.error('FAIL:', e && e.stack || e); }
  finally { try { if (b) await b.close(); } catch (e) { } try { server.close(); } catch (e) { } }
})();
