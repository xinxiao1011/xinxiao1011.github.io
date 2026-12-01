/* 第 117 轮 · 机械臂 vs 全台静态件：逐帧 OBB-SAT 相交审计
 * 输出：每条流程/每段里「哪个臂件 × 哪个台件 × 穿透深度(mm) × 发生在本地时间」
 * 单位：世界单位 × 418.9 ≈ mm（本项目 1 mm = 0.00238555 世界单位）
 */
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs'), os = require('os');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin', PORT = 9522;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.stl': 'model/stl', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d);
  });
});
const wait = ms => new Promise(r => setTimeout(r, ms));
const ONLY = process.argv[2] ? process.argv[2].split(',').map(Number) : null;   // 只跑指定流程（1 基）

(async () => {
  let b = null;
  try {
    await new Promise((r, j) => { server.on('error', j); server.listen(PORT, r); });
    b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 1800000, userDataDir: path.join(os.tmpdir(), 'wb_cl117_' + Date.now()), args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
    const pg = await b.newPage();
    await pg.setViewport({ width: 900, height: 700 });
    pg.on('pageerror', e => console.log('[pageerror]', e.message));
    await pg.goto('http://127.0.0.1:' + PORT + '/index.html?v=' + Date.now(), { waitUntil: 'load' });
    await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
    await wait(700);

    await pg.evaluate(() => {
      const T = window.__THREE, v = window.__twin;
      const MM = 1 / 0.00238555;                 // 世界 → mm
      const W = window.__AUD = { MM };

      /* ---- 机械臂可动件：RIG_J1 子树里顶点数 >= 400 的可见 mesh ---- */
      const j1 = v.root.getObjectByName('RIG_J1');
      const arm = [];
      j1.traverse(o => {
        if (!o.isMesh || !o.geometry || !o.geometry.attributes.position) return;
        if (o.geometry.attributes.position.count < 400) return;
        arm.push(o);
      });
      W.arm = arm;

      /* ---- 静态件：可见、非臂、非底座、非 FLOW_*、非辅助对象 ---- */
      const armSet = new Set(); j1.traverse(o => armSet.add(o));
      const baseN = v.root.getObjectByName('IRB_BASE_NODE');
      const baseSet = new Set(); if (baseN) baseN.traverse(o => baseSet.add(o));
      const stat = [];
      v.scene.traverse(o => {
        if (!o.isMesh || !o.geometry || !o.geometry.attributes.position) return;
        if (armSet.has(o) || baseSet.has(o)) return;
        if (!o.visible) return;
        let p = o, skip = false;
        while (p) { if (armSet.has(p) || baseSet.has(p)) { skip = true; break; } p = p.parent; }
        if (skip) return;
        const nm = o.name || '';
        if (/^FLOW_|^补_盒台盒子|^BATCH_|^LABEL_/.test(nm)) return;
        if (o.isCSS2DObject) return;
        stat.push(o);
      });
      W.stat = stat;
      W.statBB = stat.map(o => new T.Box3().setFromObject(o));

      /* ---- OBB ---- */
      const mkOBB = (o, out) => {
        const g = o.geometry;
        if (!g.boundingBox) g.computeBoundingBox();
        const bb = g.boundingBox;
        const c = bb.getCenter(new T.Vector3()), h = bb.getSize(new T.Vector3()).multiplyScalar(0.5);
        const e = o.matrixWorld.elements;
        const ax = [new T.Vector3(e[0], e[1], e[2]), new T.Vector3(e[4], e[5], e[6]), new T.Vector3(e[8], e[9], e[10])];
        const sc = ax.map(a => a.length());
        ax.forEach(a => a.normalize());
        out.c.copy(c).applyMatrix4(o.matrixWorld);
        out.h.set(h.x * sc[0], h.y * sc[1], h.z * sc[2]);
        out.a[0].copy(ax[0]); out.a[1].copy(ax[1]); out.a[2].copy(ax[2]);
        return out;
      };
      const obbFromBox = (bb, out) => {
        bb.getCenter(out.c); bb.getSize(out.h).multiplyScalar(0.5);
        out.h.x = Math.max(out.h.x, 1e-6); out.h.y = Math.max(out.h.y, 1e-6); out.h.z = Math.max(out.h.z, 1e-6);
        out.a[0].set(1, 0, 0); out.a[1].set(0, 1, 0); out.a[2].set(0, 0, 1);
        return out;
      };
      const newOBB = () => ({ c: new T.Vector3(), h: new T.Vector3(), a: [new T.Vector3(), new T.Vector3(), new T.Vector3()] });

      const _R = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], _A = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
      /* 返回 {hit, depth} —— 15 轴 SAT，depth 为最小重叠量 */
      const sat = (A, B) => {
        const ea = [A.h.x, A.h.y, A.h.z], eb = [B.h.x, B.h.y, B.h.z];
        const Av = A.a, Bv = B.a;
        for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
          _R[i][j] = Av[i].dot(Bv[j]);
          _A[i][j] = Math.abs(_R[i][j]) + 1e-9;
        }
        const d = new T.Vector3().subVectors(B.c, A.c);
        const t = [d.dot(Av[0]), d.dot(Av[1]), d.dot(Av[2])];
        let best = Infinity;
        // A 的三轴
        for (let i = 0; i < 3; i++) {
          const ra = ea[i];
          const rb = eb[0] * _A[i][0] + eb[1] * _A[i][1] + eb[2] * _A[i][2];
          const ov = ra + rb - Math.abs(t[i]);
          if (ov <= 0) return { hit: false, depth: ov };
          if (ov < best) best = ov;
        }
        // B 的三轴
        for (let j = 0; j < 3; j++) {
          const ra = ea[0] * _A[0][j] + ea[1] * _A[1][j] + ea[2] * _A[2][j];
          const rb = eb[j];
          const tb = t[0] * _R[0][j] + t[1] * _R[1][j] + t[2] * _R[2][j];
          const ov = ra + rb - Math.abs(tb);
          if (ov <= 0) return { hit: false, depth: ov };
          if (ov < best) best = ov;
        }
        // 9 条叉积轴
        for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
          const i1 = (i + 1) % 3, i2 = (i + 2) % 3, j1 = (j + 1) % 3, j2 = (j + 2) % 3;
          const ra = ea[i1] * _A[i2][j] + ea[i2] * _A[i1][j];
          const rb = eb[j1] * _A[i][j2] + eb[j2] * _A[i][j1];
          const tv = Math.abs(t[i2] * _R[i1][j] - t[i1] * _R[i2][j]);
          const ov = ra + rb - tv;
          if (ov <= 0) return { hit: false, depth: ov };
          if (ov < best) best = ov;
        }
        return { hit: true, depth: best };
      };
      W.mkOBB = mkOBB; W.obbFromBox = obbFromBox; W.newOBB = newOBB; W.sat = sat;

      const oA = newOBB(), oB = newOBB();
      W.oA = oA; W.oB = oB;

      /* ---- 单帧扫描 ---- */
      W.scan = () => {
        const v2 = window.__twin;
        v2.scene.updateMatrixWorld(true);
        const hits = [];
        for (const a of W.arm) {
          mkOBB(a, oA);
          const ab = new T.Box3(
            new T.Vector3(oA.c.x - oA.h.length(), oA.c.y - oA.h.length(), oA.c.z - oA.h.length()),
            new T.Vector3(oA.c.x + oA.h.length(), oA.c.y + oA.h.length(), oA.c.z + oA.h.length()));
          for (let k = 0; k < W.stat.length; k++) {
            if (!ab.intersectsBox(W.statBB[k])) continue;
            obbFromBox(W.statBB[k], oB);
            const r = sat(oA, oB);
            if (r.hit) hits.push({ arm: a.name, part: W.stat[k].name || '(无名)', d: r.depth * MM });
          }
        }
        hits.sort((x, y) => y.d - x.d);
        return hits;
      };
    });

    const stages = await pg.evaluate(() => window.__twin.flowAction ? null : null);
    const res = [];
    const NST = 10;
    for (let s = 1; s <= NST; s++) {
      if (ONLY && ONLY.indexOf(s) < 0) continue;
      const r = await pg.evaluate((s) => {
        const fa = window.__twin.flowAction, W = window.__AUD;
        fa.trigger();
        fa.stage = s - 1; fa.seg = 0; fa.t = 0; fa.elapsed = 0;
        const segs = window.__SEGS ? window.__SEGS[s - 1] : null;
        const out = []; let frames = 0, worst = null;
        const perSeg = new Map();
        while (fa.active && frames < 6000) {
          fa.update(1 / 60);
          frames++;
          if (!fa.active) break;
          if (fa.stage !== s - 1) break;          // 跑完本流程就停，别串到下一流程
          if (frames % 2 === 0) {
            const hits = W.scan();
            if (hits.length) {
              const top = hits[0];
              const key = fa.seg;
              const cur = perSeg.get(key) || { seg: key, n: 0, worst: 0, part: '', arm: '' };
              cur.n++;
              if (top.d > cur.worst) { cur.worst = top.d; cur.part = top.part; cur.arm = top.arm; }
              perSeg.set(key, cur);
              if (!worst || top.d > worst.d) worst = { d: top.d, arm: top.arm, part: top.part, seg: fa.seg, t: +fa.t.toFixed(2), el: +fa.elapsed.toFixed(2) };
            }
          }
        }
        return { frames, worst, segs: [...perSeg.values()].sort((a, b) => a.seg - b.seg) };
      }, s);
      res.push({ stage: s, ...r });
      const w = r.worst;
      console.log(`流程${s}: 帧=${r.frames} ` + (w ? `最重 ${w.d.toFixed(1)}mm  ${w.arm} × ${w.part}  @段${w.seg}` : '无相交'));
      for (const sg of r.segs) console.log(`    段${sg.seg}: 帧数${sg.n} 最深 ${sg.worst.toFixed(1)}mm  ${sg.arm} × ${sg.part}`);
    }
    fs.writeFileSync(path.join(ROOT, 'tools/qa/_scratch/round117/audit_arm.json'), JSON.stringify(res, null, 1));
    console.log('--- saved audit_arm.json ---');
  } catch (e) { console.error('FAIL:', e && e.stack || e); }
  finally { try { if (b) await b.close(); } catch (e) { } try { server.close(); } catch (e) { } }
})();
