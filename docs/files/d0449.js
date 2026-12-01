/* 第 117 轮 · 精确间隙量测：臂体表面点 vs 台面三角面，逐帧取最小值
 * 输出：每流程最小间隙(mm) + 位置 + 对应台件 + 时刻；并按 5mm 分档统计
 * 关键：点-三角精确距离（不是 OBB/包围盒近似）
 */
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs'), os = require('os');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin', PORT = 9534;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.stl': 'model/stl', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d);
  });
});
const wait = ms => new Promise(r => setTimeout(r, ms));
const ONLY = process.argv[2] && process.argv[2] !== 'all' ? process.argv[2].split(',').map(Number) : null;
const STEP = parseInt(process.argv[3] || '6');
const SHIFT = (process.argv[4] || '0,0,0').split(',').map(Number);

(async () => {
  let b = null;
  try {
    await new Promise((r, j) => { server.on('error', j); server.listen(PORT, r); });
    b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 2400000, userDataDir: path.join(os.tmpdir(), 'wb_clr_' + Date.now()), args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
    const pg = await b.newPage();
    await pg.setViewport({ width: 900, height: 700 });
    pg.on('pageerror', e => console.log('[pageerror]', e.message));
    await pg.goto('http://127.0.0.1:' + PORT + '/index.html?v=' + Date.now(), { waitUntil: 'load' });
    await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
    await wait(700);

    const build = await pg.evaluate((SHIFT) => {
      if (SHIFT && (SHIFT[0] || SHIFT[1] || SHIFT[2])) {
        const v0 = window.__twin;
        v0.scene.traverse(o => {
          if (o.isMesh && o.name === '工作台_工装67') { o.position.x += SHIFT[1]; o.position.z += SHIFT[2]; }
        });
        window.__twin.scene.updateMatrixWorld(true);
        console.log('[SHIFT] camera moved by', SHIFT.join(','));
      }
      const T = window.__THREE, v = window.__twin, MM = 1 / 0.00238555;
      const t0 = performance.now();
      const j1 = v.root.getObjectByName('RIG_J1');
      const armSet = new Set(); j1.traverse(o => armSet.add(o));
      const baseN = v.root.getObjectByName('IRB_BASE_NODE');
      const baseSet = new Set(); if (baseN) baseN.traverse(o => baseSet.add(o));
      const fa = v.flowAction;
      const carrySet = new Set();
      for (const k of ['box', 'lid', 'chip', 'tool', 'vac', 'valve', 'heat', 'cassetteBox']) {
        const o = fa[k]; if (o && o.isObject3D) o.traverse(x => carrySet.add(x));
      }
      const stat = [], sname = [], seen = new Set();
      v.scene.traverse(o => {
        if (!o.isMesh || !o.geometry || !o.geometry.attributes || !o.geometry.attributes.position) return;
        if (armSet.has(o) || baseSet.has(o) || carrySet.has(o)) return;
        const nm = o.name || '';
        if (nm !== '工作台_工装67') return;
        if (v.droppedParts && v.droppedParts.indexOf(nm) >= 0) return;
        if (seen.has(nm)) return;
        // 跳过退化件（零尺寸碎片，会造成假接触）
        const bb0 = new T.Box3().setFromObject(o);
        if (bb0.getSize(new T.Vector3()).length() < 0.006) return;
        seen.add(nm); stat.push(o); sname.push(nm);
      });

      v.scene.updateMatrixWorld(true);
      let totalTri = 0;
      const per = stat.map(o => {
        const g = o.geometry, ix = g.index, pa = g.attributes.position;
        return { o, n: ix ? ix.count / 3 : pa.count / 3, ix, pa };
      });
      for (const p of per) totalTri += Math.round(p.n);

      const bbAll = new T.Box3();
      for (const o of stat) bbAll.union(new T.Box3().setFromObject(o));
      const CL = 0.05;
      const nx = Math.ceil((bbAll.max.x - bbAll.min.x) / CL) + 2;
      const ny = Math.ceil((bbAll.max.y - bbAll.min.y) / CL) + 2;
      const nz = Math.ceil((bbAll.max.z - bbAll.min.z) / CL) + 2;
      const X0 = bbAll.min.x - CL, Y0 = bbAll.min.y - CL, Z0 = bbAll.min.z - CL;
      const NC = nx * ny * nz;

      const triPos = new Float32Array(totalTri * 9);
      const triPart = new Int32Array(totalTri);
      const triMin = new Float32Array(totalTri * 3), triMax = new Float32Array(totalTri * 3);
      let ti = 0; const vv = new T.Vector3();
      for (let pi = 0; pi < per.length; pi++) {
        const { o, ix, pa } = per[pi], m = o.matrixWorld, n = Math.round(per[pi].n);
        for (let k = 0; k < n; k++) {
          for (let c = 0; c < 3; c++) {
            const vi = ix ? ix.getX(k * 3 + c) : (k * 3 + c);
            vv.fromBufferAttribute(pa, vi).applyMatrix4(m);
            triPos[ti * 9 + c * 3] = vv.x; triPos[ti * 9 + c * 3 + 1] = vv.y; triPos[ti * 9 + c * 3 + 2] = vv.z;
          }
          const a = ti * 9;
          const x0 = Math.min(triPos[a], triPos[a + 3], triPos[a + 6]), x1 = Math.max(triPos[a], triPos[a + 3], triPos[a + 6]);
          const y0 = Math.min(triPos[a + 1], triPos[a + 4], triPos[a + 7]), y1 = Math.max(triPos[a + 1], triPos[a + 4], triPos[a + 7]);
          const z0 = Math.min(triPos[a + 2], triPos[a + 5], triPos[a + 8]), z1 = Math.max(triPos[a + 2], triPos[a + 5], triPos[a + 8]);
          triMin[ti * 3] = x0; triMin[ti * 3 + 1] = y0; triMin[ti * 3 + 2] = z0;
          triMax[ti * 3] = x1; triMax[ti * 3 + 1] = y1; triMax[ti * 3 + 2] = z1;
          triPart[ti] = pi; ti++;
        }
      }
      const cx0 = (x) => Math.min(nx - 1, Math.max(0, Math.floor((x - X0) / CL)));
      const cy0 = (y) => Math.min(ny - 1, Math.max(0, Math.floor((y - Y0) / CL)));
      const cz0 = (z) => Math.min(nz - 1, Math.max(0, Math.floor((z - Z0) / CL)));
      const cellOf = (i, j, k) => ((k * ny + j) * nx + i);
      const cnt = new Int32Array(NC + 1);
      const spanOf = (t) => [cx0(triMin[t * 3]), cx0(triMax[t * 3]), cy0(triMin[t * 3 + 1]), cy0(triMax[t * 3 + 1]), cz0(triMin[t * 3 + 2]), cz0(triMax[t * 3 + 2])];
      for (let t = 0; t < totalTri; t++) { const [i0, i1, j0, j1, k0, k1] = spanOf(t); for (let k = k0; k <= k1; k++) for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) cnt[cellOf(i, j, k) + 1]++; }
      for (let c = 0; c < NC; c++) cnt[c + 1] += cnt[c];
      const cellStart = cnt, fill = new Int32Array(cnt[NC]), occ = new Uint8Array(NC), cursor = new Int32Array(NC);
      for (let t = 0; t < totalTri; t++) {
        const [i0, i1, j0, j1, k0, k1] = spanOf(t);
        for (let k = k0; k <= k1; k++) for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const c = cellOf(i, j, k); fill[cellStart[c] + cursor[c]++] = t; occ[c] = 1; }
      }
      // 外扩 2 格(=10cm) 的占据，用于快速排除远处点
      let cur = occ;
      for (let s = 0; s < 2; s++) {
        const nxt = cur.slice();
        for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
          const c = cellOf(i, j, k); if (cur[c]) continue;
          if (cur[cellOf(i - 1, j, k)] || cur[cellOf(i + 1, j, k)] || cur[cellOf(i, j - 1, k)] || cur[cellOf(i, j + 1, k)] ||
              cur[cellOf(i, j, k - 1)] || cur[cellOf(i, j, k + 1)] || cur[cellOf(i - 1, j - 1, k)] || cur[cellOf(i + 1, j + 1, k)]) nxt[c] = 1;
        }
        cur = nxt;
      }
      const occNear = cur;

      /* 臂体采样点（局部坐标，每 mesh 抽样） */
      const arm = [];
      j1.traverse(o => {
        if (!o.isMesh || !o.geometry || !o.geometry.attributes.position) return;
        const pa = o.geometry.attributes.position;
        if (pa.count < 200) return;
        const step = Math.max(1, Math.round(pa.count / 1200));
        arm.push({ o, step, n: pa.count });
      });
      let np = 0; for (const a of arm) np += Math.ceil(a.n / a.step);

      const W = window.__CLR = {
        MM, CL, X0, Y0, Z0, nx, ny, nz, NC, occ, occNear, cellStart, fill, triPos, triPart, sname, arm,
        cx0, cy0, cz0, cellOf, np,
      };
      W.buildMs = Math.round(performance.now() - t0);
      return { stat: stat.length, tri: totalTri, arm: arm.length, pts: np, buildMs: W.buildMs };
    });
    console.log('[CLR] build ' + JSON.stringify(build));

    const res = [];
    for (let s = 1; s <= 10; s++) {
      if (ONLY && ONLY.indexOf(s) < 0) continue;
      const r = await pg.evaluate((s, STEP) => {
        const W = window.__CLR, fa = window.__twin.flowAction, T = window.__THREE;
        const MM = W.MM;
        const P = new Float32Array(W.np * 3);
        const put = { i: 0 };
        const gather = () => {
          put.i = 0;
          const tmp = new T.Vector3();
          for (const a of W.arm) {
            const o = a.o, pa = o.geometry.attributes.position, m = o.matrixWorld;
            for (let k = 0; k < a.n; k += a.step) {
              tmp.fromBufferAttribute(pa, k).applyMatrix4(m);
              P[put.i * 3] = tmp.x; P[put.i * 3 + 1] = tmp.y; P[put.i * 3 + 2] = tmp.z;
              put.i++;
            }
          }
        };
        /* 点-三角最近距离平方 */
        const d2tri = (px, py, pz, t) => {
          const b = t * 9, q = W.triPos;
          const ax = q[b], ay = q[b + 1], az = q[b + 2];
          const bx = q[b + 3], by = q[b + 4], bz = q[b + 5];
          const cx = q[b + 6], cy = q[b + 7], cz = q[b + 8];
          const abx = bx - ax, aby = by - ay, abz = bz - az;
          const acx = cx - ax, acy = cy - ay, acz = cz - az;
          const apx = px - ax, apy = py - ay, apz = pz - az;
          const d1 = abx * apx + aby * apy + abz * apz;
          const d2 = acx * apx + acy * apy + acz * apz;
          if (d1 <= 0 && d2 <= 0) return apx * apx + apy * apy + apz * apz;
          const bpx = px - bx, bpy = py - by, bpz = pz - bz;
          const d3 = abx * bpx + aby * bpy + abz * bpz;
          const d4 = acx * bpx + acy * bpy + acz * bpz;
          if (d3 >= 0 && d4 <= d3) return bpx * bpx + bpy * bpy + bpz * bpz;
          const vc = d1 * d4 - d3 * d2;
          if (vc <= 0 && d1 >= 0 && d3 <= 0) {
            const v = d1 / (d1 - d3);
            const qx = ax + abx * v, qy = ay + aby * v, qz = az + abz * v;
            return (px - qx) ** 2 + (py - qy) ** 2 + (pz - qz) ** 2;
          }
          const cpx = px - cx, cpy = py - cy, cpz = pz - cz;
          const d5 = abx * cpx + aby * cpy + abz * cpz;
          const d6 = acx * cpx + acy * cpy + acz * cpz;
          if (d6 >= 0 && d5 <= d6) return cpx * cpx + cpy * cpy + cpz * cpz;
          const vb = d5 * d2 - d1 * d6;
          if (vb <= 0 && d2 >= 0 && d6 <= 0) {
            const w = d2 / (d2 - d6);
            const qx = ax + acx * w, qy = ay + acy * w, qz = az + acz * w;
            return (px - qx) ** 2 + (py - qy) ** 2 + (pz - qz) ** 2;
          }
          const va = d3 * d6 - d5 * d4;
          if (va <= 0 && (d4 - d3) >= 0 && (d5 - d6) >= 0) {
            const w = (d4 - d3) / ((d4 - d3) + (d5 - d6));
            const qx = bx + (cx - bx) * w, qy = by + (cy - by) * w, qz = bz + (cz - bz) * w;
            return (px - qx) ** 2 + (py - qy) ** 2 + (pz - qz) ** 2;
          }
          const den = 1 / (va + vb + vc);
          const v = vb * den, w = vc * den;
          const qx = ax + abx * v + acx * w, qy = ay + aby * v + acy * w, qz = az + abz * v + acz * w;
          return (px - qx) ** 2 + (py - qy) ** 2 + (pz - qz) ** 2;
        };

        let best = Infinity, bestInfo = null;
        const perPart = new Map();
        const perSeg = new Map();
        const buckets = [0, 0, 0, 0, 0, 0];   // <2,2-5,5-10,10-20,20-40,>=40 mm
        let minAll = Infinity;
        fa.trigger(); fa.stage = s - 1; fa.seg = 0; fa.t = 0; fa.elapsed = 0;
        let frames = 0;
        while (fa.active && frames < 9000) {
          fa.update(1 / 60); frames++;
          if (!fa.active || fa.stage !== s - 1) break;
          if (frames % STEP) continue;
          window.__twin.scene.updateMatrixWorld(true);
          gather();
          for (let p = 0; p < put.i; p++) {
            const px = P[p * 3], py = P[p * 3 + 1], pz = P[p * 3 + 2];
            const c = W.cellOf(W.cx0(px), W.cy0(py), W.cz0(pz));
            if (!W.occNear[c]) continue;
            const i0 = W.cx0(px), j0 = W.cy0(py), k0 = W.cz0(pz);
            let localBest = Infinity, lt = -1;
            for (let dk = -1; dk <= 1; dk++) for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
              const ii = i0 + di, jj = j0 + dj, kk = k0 + dk;
              if (ii < 0 || jj < 0 || kk < 0 || ii >= W.nx || jj >= W.ny || kk >= W.nz) continue;
              const cc = W.cellOf(ii, jj, kk);
              const s0 = W.cellStart[cc], s1 = W.cellStart[cc + 1];
              for (let q = s0; q < s1; q++) {
                const t = W.fill[q];
                const dd = d2tri(px, py, pz, t);
                if (dd < localBest) { localBest = dd; lt = t; }
              }
            }
            if (lt < 0) continue;
            const dm = Math.sqrt(localBest) * MM;
            if (dm < 2) buckets[0]++; else if (dm < 5) buckets[1]++; else if (dm < 10) buckets[2]++;
            else if (dm < 20) buckets[3]++; else if (dm < 40) buckets[4]++; else buckets[5]++;
            if (dm < minAll) { minAll = dm; bestInfo = { d: +dm.toFixed(2), part: W.sname[W.triPart[lt]], seg: fa.seg, t: +fa.t.toFixed(2), el: +fa.elapsed.toFixed(2), x: +px.toFixed(3), y: +py.toFixed(3), z: +pz.toFixed(3) }; }
            const sg = perSeg.get(fa.seg);
            if (!sg || dm < sg.min) perSeg.set(fa.seg, { min: +dm.toFixed(2), el: +fa.elapsed.toFixed(2), x: +px.toFixed(3), y: +py.toFixed(3), z: +pz.toFixed(3) });
            const pn = W.sname[W.triPart[lt]];
            const pp = perPart.get(pn);
            if (!pp || dm < pp.min) perPart.set(pn, { min: +dm.toFixed(2), seg: fa.seg, el: +fa.elapsed.toFixed(2), x: +px.toFixed(3), y: +py.toFixed(3), z: +pz.toFixed(3) });
            else if (pp) pp.n = (pp.n || 0) + 1;
            if (dm < best) best = dm;
          }
        }
        const close = [...perPart.entries()].filter(([k, v]) => v.min < 10).sort((a, b) => a[1].min - b[1].min).slice(0, 12);
        return { frames, min: minAll === Infinity ? null : +minAll.toFixed(2), info: bestInfo, buckets, close, perSeg: [...perSeg.entries()].map(([k, v]) => [k, v]) };
      }, s, STEP);
      res.push({ stage: s, ...r });
      console.log(`\n=== 流程${s} 帧=${r.frames} 最小间隙 ${r.min} mm ===`);
      if (r.info) console.log(`   ${JSON.stringify(r.info)}`);
      console.log(`   分档(<2 / 2-5 / 5-10 / 10-20 / 20-40 / >=40 mm): ${r.buckets.join(' / ')}`);
      for (const [pn, v] of (r.close || [])) console.log(`     ${String(v.min).padStart(6)} mm  ${pn}  @段${v.seg} t=${v.el} (${v.x},${v.y},${v.z})`);
      const segs = (r.perSeg || []).filter(x => x[1].min < 40);
      if (segs.length) {
        console.log('   逐段净空(<40mm): ' + segs.map(([k, v]) => `段${k}=${v.min}@y${v.y}`).join('  '));
      }
    }
    fs.writeFileSync(path.join(ROOT, 'tools/qa/_scratch/round117/clearance.json'), JSON.stringify(res, null, 1));
    console.log('\n--- saved clearance.json ---');
  } catch (e) { console.error('FAIL:', e && e.stack || e); }
  finally { try { if (b) await b.close(); } catch (e) { } try { server.close(); } catch (e) { } }
})();
