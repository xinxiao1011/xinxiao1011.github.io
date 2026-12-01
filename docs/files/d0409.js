/* 第 117 轮 · 三角面级碰撞审计（唯一可信的仪器）
 *
 * 为什么不用 AABB/OBB 对撞：工作台里大量零件是「合并件 / 多体件」（例如 工作台_台面03
 * 的 AABB 覆盖整台 2.86×3.34×3.96），OBB 一撞就是几十上百毫米的假报。
 *
 * 做法：
 *   1) 静态几何 = 场景里所有带名字的零件（含被合并后隐藏的原件），逐三角面取世界坐标
 *   2) 建均匀空间格（cell 50 mm），每格存三角形索引；另存 8 bit 占据位图
 *   3) 机械臂按「结构件」逐件取 OBB；先用占据位图粗筛，命中才做 13 轴 OBB-三角 SAT
 *   4) 输出：流程/段/时刻 + 臂件名 + 台件名 + 穿透深度(mm) + 接触点世界坐标
 *
 * 用法：node audit_tri.js [1,2,3] [marginCells]
 */
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs'), os = require('os');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin', PORT = 9528;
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
const MARGIN = parseInt(process.argv[3] || '0');         // 占据位图外扩格数（1 格 = 50 mm）
const STEP = parseInt(process.argv[4] || '3');           // 每 N 帧检一次

(async () => {
  let b = null;
  try {
    await new Promise((r, j) => { server.on('error', j); server.listen(PORT, r); });
    b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 2400000, userDataDir: path.join(os.tmpdir(), 'wb_tri_' + Date.now()), args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
    const pg = await b.newPage();
    await pg.setViewport({ width: 900, height: 700 });
    pg.on('pageerror', e => console.log('[pageerror]', e.message));
    pg.on('console', m => { const t = m.text(); if (/^\[TRI\]/.test(t)) console.log(t); });
    await pg.goto('http://127.0.0.1:' + PORT + '/index.html?v=' + Date.now(), { waitUntil: 'load' });
    await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
    await wait(700);

    const build = await pg.evaluate((MARGIN) => {
      const T = window.__THREE, v = window.__twin;
      const t0 = performance.now();
      const MM = 1 / 0.00238555;

      /* ---- 静态件（按名字去重，保留首个） ---- */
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
        if (!nm || /^BATCH_|^LABEL_|^FLOW_|^补_盒台盒子/.test(nm)) return;
        if (v.droppedParts && v.droppedParts.indexOf(nm) >= 0) return;
        if (seen.has(nm)) return;
        seen.add(nm); stat.push(o); sname.push(nm);
      });

      /* ---- 收集三角面（世界坐标） ---- */
      v.scene.updateMatrixWorld(true);
      let totalTri = 0;
      const per = stat.map(o => {
        const g = o.geometry, ix = g.index, pa = g.attributes.position;
        return { o, n: ix ? ix.count / 3 : pa.count / 3, ix, pa };
      });
      for (const p of per) totalTri += Math.round(p.n);

      /* 世界包围盒 */
      const bbAll = new T.Box3();
      for (const o of stat) bbAll.union(new T.Box3().setFromObject(o));
      const CL = 0.05;                                     // 50 mm 格
      const nx = Math.ceil((bbAll.max.x - bbAll.min.x) / CL) + 2;
      const ny = Math.ceil((bbAll.max.y - bbAll.min.y) / CL) + 2;
      const nz = Math.ceil((bbAll.max.z - bbAll.min.z) / CL) + 2;
      const X0 = bbAll.min.x - CL, Y0 = bbAll.min.y - CL, Z0 = bbAll.min.z - CL;
      const NC = nx * ny * nz;

      const triPos = new Float32Array(totalTri * 9);
      const triPart = new Int32Array(totalTri);
      const triMin = new Float32Array(totalTri * 3), triMax = new Float32Array(totalTri * 3);

      let ti = 0;
      const vv = new T.Vector3();
      for (let pi = 0; pi < per.length; pi++) {
        const { o, ix, pa } = per[pi], m = o.matrixWorld;
        const n = Math.round(per[pi].n);
        for (let k = 0; k < n; k++) {
          for (let c = 0; c < 3; c++) {
            const vi = ix ? ix.getX(k * 3 + c) : (k * 3 + c);
            vv.fromBufferAttribute(pa, vi).applyMatrix4(m);
            triPos[ti * 9 + c * 3] = vv.x; triPos[ti * 9 + c * 3 + 1] = vv.y; triPos[ti * 9 + c * 3 + 2] = vv.z;
          }
          let x0 = Math.min(triPos[ti * 9], triPos[ti * 9 + 3], triPos[ti * 9 + 6]);
          let y0 = Math.min(triPos[ti * 9 + 1], triPos[ti * 9 + 4], triPos[ti * 9 + 7]);
          let z0 = Math.min(triPos[ti * 9 + 2], triPos[ti * 9 + 5], triPos[ti * 9 + 8]);
          let x1 = Math.max(triPos[ti * 9], triPos[ti * 9 + 3], triPos[ti * 9 + 6]);
          let y1 = Math.max(triPos[ti * 9 + 1], triPos[ti * 9 + 4], triPos[ti * 9 + 7]);
          let z1 = Math.max(triPos[ti * 9 + 2], triPos[ti * 9 + 5], triPos[ti * 9 + 8]);
          triMin[ti * 3] = x0; triMin[ti * 3 + 1] = y0; triMin[ti * 3 + 2] = z0;
          triMax[ti * 3] = x1; triMax[ti * 3 + 1] = y1; triMax[ti * 3 + 2] = z1;
          triPart[ti] = pi;
          ti++;
        }
      }

      /* ---- 空间格：两遍法 ---- */
      const cx0 = (x) => Math.min(nx - 1, Math.max(0, Math.floor((x - X0) / CL)));
      const cy0 = (y) => Math.min(ny - 1, Math.max(0, Math.floor((y - Y0) / CL)));
      const cz0 = (z) => Math.min(nz - 1, Math.max(0, Math.floor((z - Z0) / CL)));
      const cellOf = (i, j, k) => ((k * ny + j) * nx + i);

      const cnt = new Int32Array(NC + 1);
      const span = (t) => {
        const i0 = cx0(triMin[t * 3]), i1 = cx0(triMax[t * 3]);
        const j0 = cy0(triMin[t * 3 + 1]), j1 = cy0(triMax[t * 3 + 1]);
        const k0 = cz0(triMin[t * 3 + 2]), k1 = cz0(triMax[t * 3 + 2]);
        return [i0, i1, j0, j1, k0, k1];
      };
      for (let t = 0; t < totalTri; t++) {
        const [i0, i1, j0, j1, k0, k1] = span(t);
        for (let k = k0; k <= k1; k++) for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) cnt[cellOf(i, j, k) + 1]++;
      }
      for (let c = 0; c < NC; c++) cnt[c + 1] += cnt[c];
      const cellStart = cnt;
      const fill = new Int32Array(cnt[NC]);
      const occ = new Uint8Array(NC);
      const cursor = new Int32Array(NC);
      for (let t = 0; t < totalTri; t++) {
        const [i0, i1, j0, j1, k0, k1] = span(t);
        for (let k = k0; k <= k1; k++) for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
          const c = cellOf(i, j, k);
          fill[cellStart[c] + cursor[c]++] = t;
          occ[c] = 1;
        }
      }
      /* 外扩 MARGIN 格（26 邻域），用于「留出安全间隙」的验收 */
      if (MARGIN > 0) {
        let cur = occ;
        for (let s = 0; s < MARGIN; s++) {
          const nxt = cur.slice();
          for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
            if (cur[cellOf(i, j, k)]) continue;
            let hit = 0;
            for (let dk = -1; dk <= 1 && !hit; dk++) for (let dj = -1; dj <= 1 && !hit; dj++) for (let di = -1; di <= 1; di++) {
              if (cur[cellOf(i + di, j + dj, k + dk)]) { hit = 1; break; }
            }
            if (hit) nxt[cellOf(i, j, k)] = 1;
          }
          cur = nxt;
        }
        occ.set(cur);
      }

      /* ---- 机械臂结构件 ---- */
      const arm = [];
      j1.traverse(o => {
        if (!o.isMesh || !o.geometry || !o.geometry.attributes.position) return;
        if (o.geometry.attributes.position.count < 300) return;
        arm.push(o);
      });

      const W = window.__TRI = {
        MM, CL, X0, Y0, Z0, nx, ny, nz, NC, occ, cellStart, fill, triPos, triPart, triMin, triMax, sname, stat, arm,
        cx0, cy0, cz0, cellOf,
        statCnt: stat.length, totalTri,
        buildMs: Math.round(performance.now() - t0),
      };
      return { statCnt: stat.length, totalTri, nx, ny, nz, NC, armCnt: arm.length, buildMs: W.buildMs, margin: MARGIN };
    }, MARGIN);
    console.log('[TRI] build ' + JSON.stringify(build));

    /* 查询 + 推进 */
    const res = [];
    for (let s = 1; s <= 10; s++) {
      if (ONLY && ONLY.indexOf(s) < 0) continue;
      const r = await pg.evaluate((s, STEP) => {
        const W = window.__TRI, fa = window.__twin.flowAction;
        const MM = W.MM, CL = W.CL;
        const oA = { c: new window.__THREE.Vector3(), h: new window.__THREE.Vector3(), a: [new window.__THREE.Vector3(), new window.__THREE.Vector3(), new window.__THREE.Vector3()] };
        const mkOBB = (o) => {
          const g = o.geometry; if (!g.boundingBox) g.computeBoundingBox();
          const bb = g.boundingBox;
          bb.getCenter(oA.c); bb.getSize(oA.h).multiplyScalar(0.5);
          const e = o.matrixWorld.elements;
          const ax = [new window.__THREE.Vector3(e[0], e[1], e[2]), new window.__THREE.Vector3(e[4], e[5], e[6]), new window.__THREE.Vector3(e[8], e[9], e[10])];
          const sc = ax.map(t => t.length()); ax.forEach(t => t.normalize());
          oA.c.applyMatrix4(o.matrixWorld);
          oA.h.set(oA.h.x * sc[0], oA.h.y * sc[1], oA.h.z * sc[2]);
          oA.a[0].copy(ax[0]); oA.a[1].copy(ax[1]); oA.a[2].copy(ax[2]);
        };
        /* 13 轴 OBB-三角 SAT，返回穿透深度（世界单位） */
        const tv = [0, 0, 0, 0, 0, 0, 0, 0, 0];
        const P = [0, 0, 0, 0, 0, 0, 0, 0, 0];
        const axes = [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]];
        const satTri = (t) => {
          const p = W.triPos, o = t * 9;
          for (let i = 0; i < 9; i++) tv[i] = p[o + i] - (i % 3 === 0 ? oA.c.x : i % 3 === 1 ? oA.c.y : oA.c.z);
          // 13 轴
          axes[0][0] = oA.a[0].x; axes[0][1] = oA.a[0].y; axes[0][2] = oA.a[0].z;
          axes[1][0] = oA.a[1].x; axes[1][1] = oA.a[1].y; axes[1][2] = oA.a[1].z;
          axes[2][0] = oA.a[2].x; axes[2][1] = oA.a[2].y; axes[2][2] = oA.a[2].z;
          // 法线
          const e1 = [tv[3] - tv[0], tv[4] - tv[1], tv[5] - tv[2]];
          const e2 = [tv[6] - tv[0], tv[7] - tv[1], tv[8] - tv[2]];
          axes[3][0] = e1[1] * e2[2] - e1[2] * e2[1];
          axes[3][1] = e1[2] * e2[0] - e1[0] * e2[2];
          axes[3][2] = e1[0] * e2[1] - e1[1] * e2[0];
          let ai = 4;
          const edges = [[tv[0], tv[1], tv[2], e1], [tv[3], tv[4], tv[5], e2], [tv[6], tv[7], tv[8], [tv[0] - tv[6], tv[1] - tv[7], tv[2] - tv[8]]]];
          for (let u = 0; u < 3; u++) for (let q = 0; q < 3; q++) {
            const A = oA.a[u], E = edges[q][3];
            axes[ai][0] = A.y * E[2] - A.z * E[1];
            axes[ai][1] = A.z * E[0] - A.x * E[2];
            axes[ai][2] = A.x * E[1] - A.y * E[0];
            ai++;
          }
          let best = Infinity;
          for (let k = 0; k < 13; k++) {
            const ax = axes[k];
            const L = Math.hypot(ax[0], ax[1], ax[2]);
            if (L < 1e-9) continue;                       // 退化轴跳过
            const ux = ax[0] / L, uy = ax[1] / L, uz = ax[2] / L;
            const r = oA.h.x * Math.abs(oA.a[0].x * ux + oA.a[0].y * uy + oA.a[0].z * uz)
              + oA.h.y * Math.abs(oA.a[1].x * ux + oA.a[1].y * uy + oA.a[1].z * uz)
              + oA.h.z * Math.abs(oA.a[2].x * ux + oA.a[2].y * uy + oA.a[2].z * uz);
            const s1 = tv[0] * ux + tv[1] * uy + tv[2] * uz;
            const s2 = tv[3] * ux + tv[4] * uy + tv[5] * uz;
            const s3 = tv[6] * ux + tv[7] * uy + tv[8] * uz;
            const tmin = Math.min(s1, s2, s3), tmax = Math.max(s1, s2, s3);
            if (tmin > r || tmax < -r) return 0;
            const ov = Math.min(r, tmax) - Math.max(-r, tmin);
            if (ov < best) best = ov;
          }
          return best === Infinity ? 0 : best;
        };

        /* 一次扫描：返回最深命中 */
        const scan = () => {
          const v2 = window.__twin;
          v2.scene.updateMatrixWorld(true);
          let best = null;
          for (const a of W.arm) {
            if (!a.visible) continue;
            mkOBB(a);
            // OBB 的 AABB → 格范围
            const rr = Math.hypot(oA.h.x, oA.h.y, oA.h.z);
            const i0 = W.cx0(oA.c.x - rr), i1 = W.cx0(oA.c.x + rr);
            const j0 = W.cy0(oA.c.y - rr), j1 = W.cy0(oA.c.y + rr);
            const k0 = W.cz0(oA.c.z - rr), k1 = W.cz0(oA.c.z + rr);
            let cand = 0;
            for (let k = k0; k <= k1; k++) for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (W.occ[W.cellOf(i, j, k)]) cand++;
            if (!cand) continue;
            let seenTri = W._stamp || (W._stamp = new Int32Array(W.totalTri).fill(-1));
            const stampId = (W._sid = (W._sid || 0) + 1);
            for (let k = k0; k <= k1; k++) for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
              const c = W.cellOf(i, j, k);
              if (!W.occ[c]) continue;
              const s0 = W.cellStart[c], s1 = W.cellStart[c + 1];
              for (let q = s0; q < s1; q++) {
                const t = W.fill[q];
                if (seenTri[t] === stampId) continue;
                seenTri[t] = stampId;
                const dp = satTri(t);
                if (dp > 0) {
                  const d = dp * MM;
                  if (!best || d > best.d) {
                    best = { d, arm: a.name || a.type, part: W.sname[W.triPart[t]],
                             x: +((W.triPos[t * 9] + W.triPos[t * 9 + 3] + W.triPos[t * 9 + 6]) / 3).toFixed(3),
                             y: +((W.triPos[t * 9 + 1] + W.triPos[t * 9 + 4] + W.triPos[t * 9 + 7]) / 3).toFixed(3),
                             z: +((W.triPos[t * 9 + 2] + W.triPos[t * 9 + 5] + W.triPos[t * 9 + 8]) / 3).toFixed(3) };
                  }
                }
              }
            }
          }
          return best;
        };

        fa.trigger(); fa.stage = s - 1; fa.seg = 0; fa.t = 0; fa.elapsed = 0;
        const pairs = new Map(); let frames = 0;
        while (fa.active && frames < 8000) {
          fa.update(1 / 60); frames++;
          if (!fa.active || fa.stage !== s - 1) break;
          if (frames % STEP === 0) {
            const h = scan();
            if (h) {
              const k = h.arm + ' × ' + h.part;
              const cur = pairs.get(k) || { k, max: 0, seg: -1, el: 0, n: 0, x: 0, y: 0, z: 0 };
              cur.n++;
              if (h.d > cur.max) { cur.max = h.d; cur.seg = fa.seg; cur.el = +fa.elapsed.toFixed(2); cur.x = h.x; cur.y = h.y; cur.z = h.z; }
              pairs.set(k, cur);
            }
          }
        }
        return { frames, list: [...pairs.values()].sort((a, b) => b.max - a.max).slice(0, 14) };
      }, s, STEP);
      res.push({ stage: s, ...r });
      console.log(`\n=== 流程${s}  帧=${r.frames} ===`);
      if (!r.list.length) console.log('   ✓ 无相交');
      for (const h of r.list) console.log(`   ${h.max.toFixed(1).padStart(7)} mm  ${h.k}   @段${h.seg} t=${h.el}  接触点(${h.x},${h.y},${h.z})`);
    }
    fs.writeFileSync(path.join(ROOT, 'tools/qa/_scratch/round117/audit_tri.json'), JSON.stringify(res, null, 1));
    console.log('\n--- saved audit_tri.json ---');
  } catch (e) { console.error('FAIL:', e && e.stack || e); }
  finally { try { if (b) await b.close(); } catch (e) { } try { server.close(); } catch (e) { } }
})();
