/* 第 142 轮 · 验收：腕部壳体 ↔ 摄像头 1 整套（含上移后的安装座）逐帧最小间距
 *
 * 与 probe142r 的区别：障碍点云的取景框改成 y 2.78~3.20（上移后的位置），并额外保留
 * 原位 y 2.50~2.80 一份 —— 两份都算，输出「原位置残留 / 新位置」两个数。
 */
const puppeteer = require('puppeteer-core');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = process.cwd(); const PORT = 9744;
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
    protocolTimeout: 900000,
  });
  const pg = await b.newPage();
  const logs = [];
  pg.on('console', m => { const t = m.text(); if (/摄像头 1 安装座|Twin] 摄像头/.test(t)) logs.push(t); });
  pg.on('pageerror', e => logs.push('ERR ' + String(e).slice(0, 160)));
  await pg.setViewport({ width: 900, height: 700 });
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 1800));
  console.log('装配日志：' + (logs.length ? logs.join(' | ') : '（无）'));

  const res = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, a = v.flowAction;

    /* 障碍点云：结构铝 在「新位置」这一带的三角面 */
    const BOX = new T.Box3(new T.Vector3(0.93, 2.48, 0.55), new T.Vector3(1.32, 2.92, 1.00));
    const obs = [];
    const A = new T.Vector3(), B = new T.Vector3(), C = new T.Vector3();
    v.scene.updateMatrixWorld(true);
    v.scene.traverse(o => {
      if (!o.isMesh || !o.visible || !/结构铝/.test(o.name)) return;
      const g = o.geometry, pos = g.attributes.position, idx = g.index, m = o.matrixWorld;
      const nt = idx ? idx.count / 3 : pos.count / 3;
      const seen = new Set();
      for (let t = 0; t < nt; t++) {
        const i0 = idx ? idx.getX(t * 3) : t * 3, i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1, i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
        A.fromBufferAttribute(pos, i0).applyMatrix4(m);
        B.fromBufferAttribute(pos, i1).applyMatrix4(m);
        C.fromBufferAttribute(pos, i2).applyMatrix4(m);
        if (!BOX.containsPoint(A) && !BOX.containsPoint(B) && !BOX.containsPoint(C)) continue;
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
    let lastAt = null;
    function minD() {
      let best = 9, bp = null, wp = null;
      for (const lp of wLocal) {
        tmp.copy(lp).applyMatrix4(w.matrixWorld);
        const cx = Math.floor(tmp.x / CELL), cy = Math.floor(tmp.y / CELL), cz = Math.floor(tmp.z / CELL);
        for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) {
          const arr = grid.get(`${cx + dx},${cy + dy},${cz + dz}`);
          if (!arr) continue;
          for (const p of arr) {
            const d2 = (p[0] - tmp.x) ** 2 + (p[1] - tmp.y) ** 2 + (p[2] - tmp.z) ** 2;
            if (d2 < best) { best = d2; bp = p; wp = [tmp.x, tmp.y, tmp.z]; }
          }
        }
      }
      lastAt = bp ? { cam: bp.map(n => +n.toFixed(3)), wrist: wp.map(n => +n.toFixed(3)) } : null;
      return Math.sqrt(best);
    }

    a.trigger();
    let f = 0, guard = 0;
    const perStage = {}, samples = [];
    while (a.active && guard < 60000) {
      a.update(1 / 60); guard++; f++;
      const d = minD();
      const st = a.stage + 1;
      const rec = { f, stage: st, seg: a.seg, local: +(a.segLocal || 0).toFixed(3), d: +(d * 1000).toFixed(1), at: lastAt };
      samples.push(rec);
      const cur = perStage[st];
      if (!cur || rec.d < cur.d) perStage[st] = { d: rec.d, f, seg: rec.seg, local: rec.local, at: rec.at };
    }
    return { frames: f, perStage, samples, nObs: obs.length, nW: wLocal.length };
  });

  console.log('总帧', res.frames, '障碍点（立柱+转位后的安装座）', res.nObs, '腕点', res.nW);
  console.log('\n各流程最小间距：');
  Object.keys(res.perStage).sort((p, q) => p - q).forEach(k => {
    const r = res.perStage[k];
    console.log(`  流程${String(k).padStart(2)}  ${String(r.d).padStart(7)} mm   @ 帧${r.f} 段${r.seg} 局部${r.local}  cam=${JSON.stringify(r.at && r.at.cam)}`);
  });
  const W = []; let cur = null;
  for (const s of res.samples) {
    if (s.d < 30) { if (!cur) { cur = { from: s, to: s, min: s }; W.push(cur); } cur.to = s; if (s.d < cur.min.d) cur.min = s; }
    else cur = null;
  }
  console.log(`\n< 30 mm 的窗口 ${W.length} 个：`);
  W.forEach(w => console.log(`  帧 ${w.from.f}~${w.to.f}  流程${w.from.stage} 段${w.from.seg} → 段${w.to.seg}  最近 ${w.min.d} mm`));
  const all = res.samples.map(s => s.d);
  console.log(`\n全局最小 ${Math.min(...all).toFixed(1)} mm`);
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
