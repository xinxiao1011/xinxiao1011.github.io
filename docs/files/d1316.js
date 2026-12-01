/* 第 142 轮 · 探针 R：全流程逐帧扫「腕部壳体 ↔ 摄像头铝型材支架」的最小间距
 *
 * 为什么只看这一对：probe142p 逐件量下来，最近的是 BATCH_新_结构铝（0.4 mm，位置
 * (1.074, 2.605, 0.749)），比第二近的 末端放置台_夹爪01（71 mm）小两个数量级。
 *
 * 做法：把支架在这一带的三角面按 8 mm 采样成静态点云 + 30 mm 体素表；
 *       腕部按 12 mm 采样成局部点云，每帧只换矩阵，取最近距离。
 * 输出：① 每个流程的最小间距 / 帧号 / 位置；② 连续「< 15 mm」窗口清单。
 */
const puppeteer = require('puppeteer-core');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = process.cwd(); const PORT = 9732;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm', '.json': 'application/json', '.png': 'image/png' };
const srv = http.createServer((q, r) => {
  let u = decodeURIComponent(q.url.split('?')[0]); if (u === '/') u = '/index.html';
  fs.readFile(path.join(ROOT, u), (e, d) => {
    if (e) { r.writeHead(404); return r.end('nf'); }
    r.writeHead(200, { 'Content-Type': MIME[path.extname(u)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    r.end(d);
  });
});
(async () => {
  await new Promise(r => srv.listen(PORT, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new',
    args: ['--no-sandbox', '--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'],
  });
  const pg = await b.newPage();
  await pg.setViewport({ width: 900, height: 700 });
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 1800));

  const res = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, a = v.flowAction;

    /* ---- 静态支架点云（只取这一带，避免把全厂铝型材都装进来） ---- */
    const ROI = new T.Box3(new T.Vector3(0.85, 2.30, 0.55), new T.Vector3(1.30, 3.05, 0.99));
    const obs = [];
    const A = new T.Vector3(), B = new T.Vector3(), C = new T.Vector3();
    v.scene.updateMatrixWorld(true);
    v.scene.traverse(o => {
      if (!o.isMesh || !o.visible) return;
      if (!/结构铝/.test(o.name)) return;
      const g = o.geometry, pos = g.attributes.position, idx = g.index, m = o.matrixWorld;
      const nt = idx ? idx.count / 3 : pos.count / 3;
      const seen = new Set();
      for (let t = 0; t < nt; t++) {
        const i0 = idx ? idx.getX(t * 3) : t * 3, i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1, i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
        A.fromBufferAttribute(pos, i0).applyMatrix4(m);
        B.fromBufferAttribute(pos, i1).applyMatrix4(m);
        C.fromBufferAttribute(pos, i2).applyMatrix4(m);
        if (!ROI.containsPoint(A) && !ROI.containsPoint(B) && !ROI.containsPoint(C)) continue;
        for (const p of [A, B, C, A.clone().add(B).multiplyScalar(0.5), B.clone().add(C).multiplyScalar(0.5), C.clone().add(A).multiplyScalar(0.5)]) {
          const k = `${Math.round(p.x / 0.008)},${Math.round(p.y / 0.008)},${Math.round(p.z / 0.008)}`;
          if (seen.has(k)) continue; seen.add(k); obs.push([p.x, p.y, p.z]);
        }
      }
    });

    const CELL = 0.03;
    const grid = new Map();
    for (const p of obs) {
      const k = `${Math.floor(p[0] / CELL)},${Math.floor(p[1] / CELL)},${Math.floor(p[2] / CELL)}`;
      let arr = grid.get(k); if (!arr) { arr = []; grid.set(k, arr); } arr.push(p);
    }

    /* ---- 腕部局部点云 ---- */
    const w = v.root.getObjectByName('IRB_J4_WRIST');
    const wLocal = (() => {
      const g = w.geometry, pos = g.attributes.position, idx = g.index;
      const nt = idx ? idx.count / 3 : pos.count / 3;
      const seen = new Set(), pts = [];
      for (let t = 0; t < nt; t++) {
        const i0 = idx ? idx.getX(t * 3) : t * 3, i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1, i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
        A.fromBufferAttribute(pos, i0); B.fromBufferAttribute(pos, i1); C.fromBufferAttribute(pos, i2);
        for (const p of [A.clone(), B.clone(), C.clone(), A.clone().add(B).multiplyScalar(0.5), A.clone().add(B).add(C).multiplyScalar(1 / 3)]) {
          const k = `${Math.round(p.x / 0.012)},${Math.round(p.y / 0.012)},${Math.round(p.z / 0.012)}`;
          if (seen.has(k)) continue; seen.add(k); pts.push(p);
        }
      }
      return pts;
    })();

    const tmp = new T.Vector3();
    function minD() {
      let best = 9;
      for (const lp of wLocal) {
        tmp.copy(lp).applyMatrix4(w.matrixWorld);
        const cx = Math.floor(tmp.x / CELL), cy = Math.floor(tmp.y / CELL), cz = Math.floor(tmp.z / CELL);
        for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) {
          const arr = grid.get(`${cx + dx},${cy + dy},${cz + dz}`);
          if (!arr) continue;
          for (const p of arr) {
            const d2 = (p[0] - tmp.x) ** 2 + (p[1] - tmp.y) ** 2 + (p[2] - tmp.z) ** 2;
            if (d2 < best) best = d2;
          }
        }
      }
      return Math.sqrt(best);
    }

    a.trigger();
    let f = 0, guard = 0;
    const perStage = {};
    const samples = [];
    let prevStage = -1;
    while (a.active && guard < 60000) {
      a.update(1 / 60); guard++; f++;
      const st = a.stage;
      if (st !== prevStage) { prevStage = st; }
      const d = minD();
      const rec = { f, stage: st + 1, seg: a.seg, local: +(a.segLocal || 0).toFixed(3), d: +(d * 1000).toFixed(1) };
      samples.push(rec);
      const key = st + 1;
      const cur = perStage[key];
      if (!cur || rec.d < cur.d) perStage[key] = { d: rec.d, f, seg: rec.seg, local: rec.local };
    }
    return { frames: f, perStage, samples, nObs: obs.length, nW: wLocal.length };
  });

  console.log('总帧', res.frames, '支架采样点', res.nObs, '腕部采样点', res.nW);
  console.log('\n各流程最小间距：');
  for (const k of Object.keys(res.perStage).sort((p, q) => p - q)) {
    const r = res.perStage[k];
    console.log(`  流程${k.padStart(2)}  ${String(r.d).padStart(6)} mm   @ 帧${r.f} 段${r.seg} 局部${r.local}`);
  }
  /* 连续 < 15 mm 的窗口 */
  const W = [];
  let cur = null;
  for (const s of res.samples) {
    if (s.d < 15) {
      if (!cur) { cur = { from: s, to: s, min: s }; W.push(cur); }
      cur.to = s; if (s.d < cur.min.d) cur.min = s;
    } else cur = null;
  }
  console.log(`\n< 15 mm 的窗口 ${W.length} 个：`);
  for (const w of W) {
    const dur = (w.to.f - w.from.f) / 60;
    console.log(`  帧 ${w.from.f}~${w.to.f}（${dur.toFixed(2)} s）  流程${w.from.stage} 段${w.from.seg}.${w.from.local} → 段${w.to.seg}.${w.to.local}  最深 ${w.min.d} mm @ 帧${w.min.f} 段${w.min.seg}.${w.min.local}`);
  }
  fs.writeFileSync(path.join(ROOT, 'tools/qa/_scratch/round142/scan_r.json'), JSON.stringify(res.samples));
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
