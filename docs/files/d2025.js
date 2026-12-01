/* 第 142 轮 · 验收 C（替换 verify142b）：**整条手臂 8 件 × 摄像头一套**逐帧最小间距
 *
 * verify142b 的毛病：十段全报 9000 mm（正好是 frameBest 的初值 9 m），但粗筛通过 4845 帧次，
 * 两个数自相矛盾 → 说明工具本身在报假阴性。本版做了三处修正：
 *   1) 体素边长 30 mm → 60 mm。数学上保证「距离 < 60 mm 的两点必落在同格或相邻格」，
 *      27 邻域查表因此不会再漏（原版 30 mm 只覆盖 ±30 mm，臂端伸进 90 mm 外就查不到）。
 *   2) 每个件都单独累计「命中格数 / 触顶次数」，能区分「真的远」和「查表落空」。
 *   3) 最近点坐标一起带出来，出问题时能直接定位。
 */
const puppeteer = require('puppeteer-core');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = process.cwd(); const PORT = 9747;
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
  pg.on('console', m => { const t = m.text(); if (/安装座绕立柱/.test(t)) logs.push(t); });
  pg.on('pageerror', e => logs.push('ERR ' + String(e).slice(0, 160)));
  await pg.setViewport({ width: 900, height: 700 });
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 1800));
  console.log('装配日志：' + (logs.length ? logs.join(' | ') : '（无）'));

  const res = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, a = v.flowAction;

    /* ---- 静态障碍：结构铝在「腕部可达范围」内的三角面（立柱 + 转位后的安装座 + 横梁） ---- */
    const REG = new T.Box3(new T.Vector3(0.90, 2.40, 0.50), new T.Vector3(1.36, 3.20, 1.06));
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

    const CELL = 0.06;                                  // 见文件头第 1 条
    const grid = new Map();
    for (const p of obs) {
      const k = `${Math.floor(p[0] / CELL)},${Math.floor(p[1] / CELL)},${Math.floor(p[2] / CELL)}`;
      let arr = grid.get(k); if (!arr) { arr = []; grid.set(k, arr); } arr.push(p);
    }

    /* ---- 手臂各件：采样成局部点云 ---- */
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
          const k = `${Math.round(p.x / 0.012)},${Math.round(p.y / 0.012)},${Math.round(p.z / 0.012)}`;
          if (seen.has(k)) continue; seen.add(k); pts.push(p);
        }
      }
      if (pts.length) parts.push({ mesh: o, pts, best: 9, hit: 0, cap: 0, at: null });
    });

    const tmp = new T.Vector3();
    /* 返回 [距离, 命中格数]；第二轮 dist===9 表示 60 mm 内没有任何障碍点 */
    function minD(P) {
      let best = 9, cells = 0, bp = null;
      const mat = P.mesh.matrixWorld;
      for (const lp of P.pts) {
        tmp.copy(lp).applyMatrix4(mat);
        const cx = Math.floor(tmp.x / CELL), cy = Math.floor(tmp.y / CELL), cz = Math.floor(tmp.z / CELL);
        for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) {
          const arr = grid.get(`${cx + dx},${cy + dy},${cz + dz}`);
          if (!arr) continue;
          cells++;
          for (const p of arr) {
            const d2 = (p[0] - tmp.x) ** 2 + (p[1] - tmp.y) ** 2 + (p[2] - tmp.z) ** 2;
            if (d2 < best) { best = d2; bp = p; }
          }
        }
      }
      P.hit += cells; P.cap += (best === 9 ? 1 : 0);
      return [Math.sqrt(best), cells, bp];
    }

    a.trigger();
    let f = 0, guard = 0, pass = 0, calls = 0, nan = 0;
    const perStage = {}, perPart = {};
    while (a.active && guard < 60000) {
      a.update(1 / 60); guard++; f++;
      v.scene.updateMatrixWorld(true);
      const st = a.stage + 1;
      for (const P of parts) {
        const bb = new T.Box3().setFromObject(P.mesh);
        if (!bb.intersectsBox(REG)) continue;
        pass++; calls++;
        const [d, cells, bp] = minD(P);
        if (!(d >= 0)) { nan++; continue; }
        if (cells === 0) continue;                      // 该帧确实离得远，不算数
        const mm = +(d * 1000).toFixed(1);
        if (mm < (perPart[P.mesh.name] === undefined ? 1e9 : perPart[P.mesh.name]))
          perPart[P.mesh.name] = mm;
        const cur = perStage[st];
        if (!cur || mm < cur.d) perStage[st] = { d: mm, name: P.mesh.name, f, seg: a.seg, local: +(a.segLocal || 0).toFixed(3), cam: bp ? bp.map(n => +n.toFixed(3)) : null };
      }
    }
    return {
      frames: f, perStage, perPart, nObs: obs.length, pass, calls, nan,
      names: parts.map(p => `${p.mesh.name}:${p.pts.length}点/${p.hit}格/${p.cap}空`),
    };
  });

  console.log(`总帧 ${res.frames}  障碍点 ${res.nObs}  粗筛通过 ${res.pass} 次  实算 ${res.calls} 次  异常 ${res.nan}`);
  console.log('各件采样：\n  ' + res.names.join('\n  '));
  console.log('\n各流程「整条手臂 ↔ 摄像头那一套」最小间距：');
  Object.keys(res.perStage).sort((p, q) => p - q).forEach(k => {
    const r = res.perStage[k];
    console.log(`  流程${String(k).padStart(2)}  ${String(r.d).padStart(7)} mm   ${r.name}  @ 帧${r.f} 段${r.seg} 局部${r.local}  障碍点=${JSON.stringify(r.cam)}`);
  });
  console.log('\n各件各自最近值：');
  Object.keys(res.perPart).sort((p, q) => res.perPart[p] - res.perPart[q])
    .forEach(k => console.log(`  ${String(res.perPart[k]).padStart(7)} mm  ${k}`));
  const all = Object.values(res.perStage).map(r => r.d);
  console.log('\n全局最小 ' + (all.length ? Math.min(...all).toFixed(1) : '-') + ' mm');
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
