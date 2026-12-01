/* probe_lift.js —— 「摄像头整体抬高」可行性量测
 *
 * 背景：盒子回到摄像头下方（x 0.916 / z 0.760）后，腕部在竖直升降时会扫过
 *       摄像头镜头筒（x 1.03~1.07，下垂到 y 2.585）与夹紧横臂（x 到 0.98，y 2.745~2.79）。
 *       横向挪摄像头会违背「盒子在摄像头下方」，所以只测「整体沿 +y 抬高」。
 *
 * 做法：摄像头是刚体，抬高 Δy 等价于把它的三角面整体平移 Δy。
 *       先按原样扫一遍，把「距离 < 50 mm」的 (臂体采样点, 摄像头三角面) 配对全部存下来，
 *       再对这些配对逐个 Δy 重算距离取最小 —— 一次扫面得到整条 Δy 曲线。
 *       三角面用 5 cm 空间格索引，否则每帧几千万次点-三角运算跑不动。
 */
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs'), os = require('os');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin', PORT = 9572;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.stl': 'model/stl', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d);
  });
});
const wait = ms => new Promise(r => setTimeout(r, ms));
const FLOWS = (process.argv[2] || '1,2,4,8').split(',').map(Number);
const STEP = parseInt(process.argv[3] || '5');

(async () => {
  let b = null;
  try {
    await new Promise((r, j) => { server.on('error', j); server.listen(PORT, r); });
    b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 2400000, userDataDir: path.join(os.tmpdir(), 'wb_lift_' + Date.now()), args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
    const pg = await b.newPage();
    await pg.setViewport({ width: 900, height: 700 });
    pg.on('pageerror', e => console.log('[pageerror]', e.message));
    await pg.goto('http://127.0.0.1:' + PORT + '/index.html?v=' + Date.now(), { waitUntil: 'load' });
    await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
    await wait(700);

    const build = await pg.evaluate(() => {
      const T = window.__THREE, v = window.__twin;
      const j1 = v.root.getObjectByName('RIG_J1');
      const armSet = new Set(); j1.traverse(o => armSet.add(o));
      const baseN = v.root.getObjectByName('IRB_BASE_NODE');
      const baseSet = new Set(); if (baseN) baseN.traverse(o => baseSet.add(o));
      const carrySet = new Set();
      for (const k of ['box', 'lid', 'chip', 'tool', 'vac', 'valve', 'heat', 'cassetteBox']) {
        const o = v.flowAction[k]; if (o && o.isObject3D) o.traverse(x => carrySet.add(x));
      }
      const cams = [];
      v.scene.traverse(o => {
        if (!o.isMesh || !o.geometry || !o.geometry.attributes || !o.geometry.attributes.position) return;
        if (o.name !== '工作台_工装67') return;
        if (armSet.has(o) || baseSet.has(o) || carrySet.has(o)) return;
        const bb = new T.Box3().setFromObject(o);
        if (bb.getSize(new T.Vector3()).length() < 0.006) return;
        cams.push(o);
      });
      v.scene.updateMatrixWorld(true);
      const tris = []; const vv = new T.Vector3();
      const BB = { x0: 9, y0: 9, z0: 9, x1: -9, y1: -9, z1: -9 };
      for (const o of cams) {
        const g = o.geometry, ix = g.index, pa = g.attributes.position, m = o.matrixWorld;
        const n = ix ? ix.count / 3 : pa.count / 3;
        for (let k = 0; k < n; k++) {
          const t = new Float64Array(9);
          for (let c = 0; c < 3; c++) {
            const vi = ix ? ix.getX(k * 3 + c) : (k * 3 + c);
            vv.fromBufferAttribute(pa, vi).applyMatrix4(m);
            t[c * 3] = vv.x; t[c * 3 + 1] = vv.y; t[c * 3 + 2] = vv.z;
            BB.x0 = Math.min(BB.x0, vv.x); BB.x1 = Math.max(BB.x1, vv.x);
            BB.y0 = Math.min(BB.y0, vv.y); BB.y1 = Math.max(BB.y1, vv.y);
            BB.z0 = Math.min(BB.z0, vv.z); BB.z1 = Math.max(BB.z1, vv.z);
          }
          tris.push(t);
        }
      }
      /* 5 cm 空间格：三角形 → 格 */
      const CL = 0.05;
      const nx = Math.ceil((BB.x1 - BB.x0) / CL) + 3, ny = Math.ceil((BB.y1 - BB.y0) / CL) + 3, nz = Math.ceil((BB.z1 - BB.z0) / CL) + 3;
      const X0 = BB.x0 - CL, Y0 = BB.y0 - CL, Z0 = BB.z0 - CL;
      const cellOf = (i, j, k) => ((k * ny + j) * nx + i);
      const cx = x => Math.min(nx - 1, Math.max(0, Math.floor((x - X0) / CL)));
      const cy = y => Math.min(ny - 1, Math.max(0, Math.floor((y - Y0) / CL)));
      const cz = z => Math.min(nz - 1, Math.max(0, Math.floor((z - Z0) / CL)));
      const buckets = new Map();
      for (let ti = 0; ti < tris.length; ti++) {
        const t = tris[ti];
        const i0 = cx(Math.min(t[0], t[3], t[6])), i1 = cx(Math.max(t[0], t[3], t[6]));
        const j0 = cy(Math.min(t[1], t[4], t[7])), j1 = cy(Math.max(t[1], t[4], t[7]));
        const k0 = cz(Math.min(t[2], t[5], t[8])), k1 = cz(Math.max(t[2], t[5], t[8]));
        for (let k = k0; k <= k1; k++) for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
          const c = cellOf(i, j, k); let arr = buckets.get(c); if (!arr) buckets.set(c, arr = []); arr.push(ti);
        }
      }
      const arm = [];
      j1.traverse(o => {
        if (!o.isMesh || !o.geometry || !o.geometry.attributes.position) return;
        const pa = o.geometry.attributes.position;
        if (pa.count < 200) return;
        arm.push({ o, n: pa.count, step: Math.max(1, Math.round(pa.count / 900)) });
      });
      window.__LIFT = { tris, arm, BB, CL, nx, ny, nz, X0, Y0, Z0, cellOf, cx, cy, cz, buckets };
      return { camMeshes: cams.length, camTris: tris.length, armMeshes: arm.length, bb: [BB.x0, BB.y0, BB.z0, BB.x1, BB.y1, BB.z1].map(n => +n.toFixed(3)) };
    });
    console.log('[LIFT] build ' + JSON.stringify(build));

    const LIFTS = [0, 20, 40, 60, 80, 100, 120];  // mm
    const out = [];
    for (const s of FLOWS) {
      const r = await pg.evaluate((s, STEP, LIFTS) => {
        const W = window.__LIFT, fa = window.__twin.flowAction, T = window.__THREE, MM = 1 / 0.00238555;
        const d2tri = (px, py, pz, t) => {
          const ax = t[0], ay = t[1], az = t[2], bx = t[3], by = t[4], bz = t[5], cx = t[6], cy = t[7], cz = t[8];
          const abx = bx - ax, aby = by - ay, abz = bz - az;
          const acx = cx - ax, acy = cy - ay, acz = cz - az;
          const apx = px - ax, apy = py - ay, apz = pz - az;
          const d1 = abx * apx + aby * apy + abz * apz, d2 = acx * apx + acy * apy + acz * apz;
          if (d1 <= 0 && d2 <= 0) return apx * apx + apy * apy + apz * apz;
          const bpx = px - bx, bpy = py - by, bpz = pz - bz;
          const d3 = abx * bpx + aby * bpy + abz * bpz, d4 = acx * bpx + acy * bpy + acz * bpz;
          if (d3 >= 0 && d4 <= d3) return bpx * bpx + bpy * bpy + bpz * bpz;
          const vc = d1 * d4 - d3 * d2;
          if (vc <= 0 && d1 >= 0 && d3 <= 0) { const v = d1 / (d1 - d3); const qx = ax + abx * v, qy = ay + aby * v, qz = az + abz * v; return (px - qx) ** 2 + (py - qy) ** 2 + (pz - qz) ** 2; }
          const cpx = px - cx, cpy = py - cy, cpz = pz - cz;
          const d5 = abx * cpx + aby * cpy + abz * cpz, d6 = acx * cpx + acy * cpy + acz * cpz;
          if (d6 >= 0 && d5 <= d6) return cpx * cpx + cpy * cpy + cpz * cpz;
          const vb = d5 * d2 - d1 * d6;
          if (vb <= 0 && d2 >= 0 && d6 <= 0) { const w = d2 / (d2 - d6); const qx = ax + acx * w, qy = ay + acy * w, qz = az + acz * w; return (px - qx) ** 2 + (py - qy) ** 2 + (pz - qz) ** 2; }
          const va = d3 * d6 - d5 * d4;
          if (va <= 0 && (d4 - d3) >= 0 && (d5 - d6) >= 0) { const w = (d4 - d3) / ((d4 - d3) + (d5 - d6)); const qx = bx + (cx - bx) * w, qy = by + (cy - by) * w, qz = bz + (cz - bz) * w; return (px - qx) ** 2 + (py - qy) ** 2 + (pz - qz) ** 2; }
          const den = 1 / (va + vb + vc), v = vb * den, w = vc * den;
          const qx = ax + abx * v + acx * w, qy = ay + aby * v + acy * w, qz = az + abz * v + acz * w;
          return (px - qx) ** 2 + (py - qy) ** 2 + (pz - qz) ** 2;
        };
        const cand = [];  // {p:[x,y,z], t, d0, part}
        const tmp = new T.Vector3();
        fa.trigger(); fa.stage = s - 1; fa.seg = 0; fa.t = 0; fa.elapsed = 0;
        let frames = 0, best0 = Infinity, bestMeta = null, samples = 0;
        while (fa.active && frames < 9000) {
          fa.update(1 / 60); frames++;
          if (!fa.active || fa.stage !== s - 1) break;
          if (frames % STEP) continue;
          window.__twin.scene.updateMatrixWorld(true);
          for (const a of W.arm) {
            const o = a.o, pa = o.geometry.attributes.position, m = o.matrixWorld;
            for (let k = 0; k < a.n; k += a.step) {
              tmp.fromBufferAttribute(pa, k).applyMatrix4(m);
              const px = tmp.x, py = tmp.y, pz = tmp.z;
              const B = W.BB;
              if (px < B.x0 - 0.05 || px > B.x1 + 0.05 || py < B.y0 - 0.05 || py > B.y1 + 0.05 || pz < B.z0 - 0.05 || pz > B.z1 + 0.05) continue;
              samples++;
              const i0 = W.cx(px), j0 = W.cy(py), k0 = W.cz(pz);
              let bd = Infinity, bt = null;
              for (let dk = -1; dk <= 1; dk++) for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
                const ii = i0 + di, jj = j0 + dj, kk = k0 + dk;
                if (ii < 0 || jj < 0 || kk < 0 || ii >= W.nx || jj >= W.ny || kk >= W.nz) continue;
                const arr = W.buckets.get(W.cellOf(ii, jj, kk)); if (!arr) continue;
                for (let q = 0; q < arr.length; q++) { const dd = d2tri(px, py, pz, W.tris[arr[q]]); if (dd < bd) { bd = dd; bt = W.tris[arr[q]]; } }
              }
              if (!bt) continue;
              const dmm = Math.sqrt(bd) * MM;
              if (dmm < 50) cand.push({ p: [px, py, pz], t: bt, d0: dmm, part: o.name || '' });
              if (dmm < best0) { best0 = dmm; bestMeta = { seg: fa.seg, el: +fa.elapsed.toFixed(2), x: +px.toFixed(3), y: +py.toFixed(3), z: +pz.toFixed(3), part: o.name || '' }; }
            }
          }
        }
        const curve = LIFTS.map(LY => {
          const dy = LY / MM;
          let mn = Infinity, at = null;
          for (const c of cand) {
            const dd = Math.sqrt(d2tri(c.p[0], c.p[1] - dy, c.p[2], c.t)) * MM;
            if (dd < mn) { mn = dd; at = c; }
          }
          return { lift: LY, minMM: mn === Infinity ? null : +mn.toFixed(1), at: at ? { x: +at.p[0].toFixed(3), y: +at.p[1].toFixed(3), z: +at.p[2].toFixed(3), part: at.part } : null };
        });
        return { frames, samples, best0MM: +best0.toFixed(2), bestMeta, candCount: cand.length, curve };
      }, s, STEP, LIFTS);
      out.push({ stage: s, ...r });
      console.log(`\n=== 流程${s} 帧=${r.frames} 采样点=${r.samples} 原样最小间隙=${r.best0MM} mm`);
      console.log('   最近处: ' + JSON.stringify(r.bestMeta) + '  候选配对=' + r.candCount);
      console.log('   抬高 → 最小间隙: ' + r.curve.map(c => `${c.lift}mm=${c.minMM}`).join('  '));
    }
    fs.writeFileSync(path.join(__dirname, 'lift_curve.json'), JSON.stringify(out, null, 1));
  } catch (e) { console.error('FAIL:', e && e.stack || e); }
  finally { try { if (b) await b.close(); } catch (e) { } try { server.close(); } catch (e) { } }
})();
