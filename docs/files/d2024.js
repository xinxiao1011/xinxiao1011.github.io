/* 第 142 轮 · 验收 B：**整条手臂**所有件 × 摄像头那一套（立柱+转位后的安装座）逐帧最小间距
 *
 * 为什么还要这一遍：verify142 只量了腕部壳体（IRB_J4_WRIST）。转位把安装座从 −x 摆到了 +z，
 * 要确认没有在别的姿态下反而撞上小臂 / 大臂 / 夹爪。
 *
 * 做法：手臂每件按 16 mm 采样成局部点云；每帧先做 AABB 粗筛（粗筛通过才算），
 * 再算点到静态障碍点云（30 mm 体素）的最小距离。
 */
const puppeteer = require('puppeteer-core');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = process.cwd(); const PORT = 9746;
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
  await pg.setViewport({ width: 900, height: 700 });
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 1800));

  const res = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, a = v.flowAction;

    /* ---- 静态障碍：结构铝在这一带的三角面（含立柱、含转位后的安装座） ---- */
    const REG = new T.Box3(new T.Vector3(0.93, 2.42, 0.52), new T.Vector3(1.34, 3.16, 1.04));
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
        if (!REG.containsPoint(A) && !REG.containsPoint(B) && !REG.containsPoint(C)) continue;
        for (const p of [A, B, C, A.clone().add(B).multiplyScalar(0.5), B.clone().add(C).multiplyScalar(0.5), C.clone().add(A).multiplyScalar(0.5)]) {
          if (!REG.containsPoint(p)) continue;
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

    /* ---- 手臂各件局部点云 ---- */
    const parts = [];
    v.root.traverse(o => {
      if (!o.isMesh || !/^IRB_/.test(o.name || '')) return;
      const g = o.geometry, pos = g.attributes.position, idx = g.index;
      const nt = idx ? idx.count / 3 : pos.count / 3;
      const seen = new Set(), pts = [];
      for (let t = 0; t < nt; t++) {
        const i0 = idx ? idx.getX(t * 3) : t * 3, i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1, i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
        A.fromBufferAttribute(pos, i0); B.fromBufferAttribute(pos, i1); C.fromBufferAttribute(pos, i2);
        for (const p of [A.clone(), B.clone(), C.clone(), A.clone().add(B).add(C).multiplyScalar(1 / 3)]) {
          const k = `${Math.round(p.x / 0.016)},${Math.round(p.y / 0.016)},${Math.round(p.z / 0.016)}`;
          if (seen.has(k)) continue; seen.add(k); pts.push(p);
        }
      }
      if (pts.length) parts.push({ mesh: o, pts, bb: new T.Box3() });
    });

    const tmp = new T.Vector3();
    const minD = (pts, mat) => {
      let best = 9;
      for (const lp of pts) {
        tmp.copy(lp).applyMatrix4(mat);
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
    };

    a.trigger();
    let f = 0, guard = 0, pass = 0;
    const perStage = {};
    while (a.active && guard < 60000) {
      a.update(1 / 60); guard++; f++;
      v.scene.updateMatrixWorld(true);
      let frameBest = { d: 9, name: null };
      for (const P of parts) {
        P.bb = new T.Box3().setFromObject(P.mesh);
        if (!P.bb.intersectsBox(REG)) continue;          // 粗筛
        pass++;
        const d = minD(P.pts, P.mesh.matrixWorld);
        if (d < frameBest.d) frameBest = { d, name: P.mesh.name };
      }
      const st = a.stage + 1;
      const cur = perStage[st];
      if (!cur || frameBest.d < cur.d) perStage[st] = { d: +(frameBest.d * 1000).toFixed(1), name: frameBest.name, f, seg: a.seg, local: +(a.segLocal || 0).toFixed(3) };
    }
    return { frames: f, perStage, nObs: obs.length, nParts: parts.length, pass, names: parts.map(p => p.mesh.name + ':' + p.pts.length) };
  });

  console.log('总帧', res.frames, '障碍点', res.nObs, '手臂件', res.nParts, '粗筛通过帧次', res.pass);
  console.log('采样：' + res.names.join('  '));
  console.log('\n各流程「整条手臂 ↔ 摄像头那一套」最小间距：');
  Object.keys(res.perStage).sort((p, q) => p - q).forEach(k => {
    const r = res.perStage[k];
    console.log(`  流程${String(k).padStart(2)}  ${String(r.d).padStart(7)} mm   ${r.name || '-'}  @ 帧${r.f} 段${r.seg} 局部${r.local}`);
  });
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
