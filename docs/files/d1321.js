/* 第 142 轮 · 探针 W：绕 TCP 俯仰「两个方向」都扫一遍，看哪个方向能在小角度上把腕部让开
 *
 * probe142k 只试了一个方向（腕心向 −u 摆，即工具上端远离摄像头），结果 2~10° 反而更近、
 * 12° 才显著好转 —— 说明那个方向是把「钟形罩下沿」推向摄像头的底座。
 * 这里把反向（工具上端向 +u 倾、下沿向外让）也扫一遍，找小角度解。
 *
 * 输出：方向 × 角度 → 最小间距 mm。
 */
const puppeteer = require('puppeteer-core');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = process.cwd(); const PORT = 9742;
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

  const out = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, a = v.flowAction;
    function sample(mesh, step, world) {
      const g = mesh.geometry, pos = g.attributes.position, idx = g.index, m = mesh.matrixWorld;
      const nt = idx ? idx.count / 3 : pos.count / 3;
      const seen = new Set(), pts = [];
      const A = new T.Vector3(), B = new T.Vector3(), C = new T.Vector3();
      const push = (p) => {
        const k = `${Math.round(p.x / step)},${Math.round(p.y / step)},${Math.round(p.z / step)}`;
        if (seen.has(k)) return; seen.add(k); pts.push(p.clone());
      };
      for (let t = 0; t < nt; t++) {
        const i0 = idx ? idx.getX(t * 3) : t * 3, i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1, i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
        A.fromBufferAttribute(pos, i0); B.fromBufferAttribute(pos, i1); C.fromBufferAttribute(pos, i2);
        if (world) { A.applyMatrix4(m); B.applyMatrix4(m); C.applyMatrix4(m); }
        push(A.clone()); push(B.clone()); push(C.clone());
        push(A.clone().add(B).multiplyScalar(0.5));
        push(B.clone().add(C).multiplyScalar(0.5));
        push(C.clone().add(A).multiplyScalar(0.5));
        push(A.clone().add(B).add(C).multiplyScalar(1 / 3));
      }
      return pts;
    }

    a.trigger();
    for (let i = 0; i < 2022; i++) a.update(1 / 60);
    v.scene.updateMatrixWorld(true);

    /* 摄像头那一整件（结构铝里这一坨）：按 ROI 抽三角面再采样，比整批准得多 */
    const ROI = { x: [0.96, 1.25], y: [2.50, 2.88], z: [0.64, 0.88] };
    const inR = (p) => p.x > ROI.x[0] && p.x < ROI.x[1] && p.y > ROI.y[0] && p.y < ROI.y[1] && p.z > ROI.z[0] && p.z < ROI.z[1];
    let src = null; v.scene.traverse(o => { if (o.isMesh && /结构铝/.test(o.name || '')) src = o; });
    const g = src.geometry, pos = g.attributes.position, idx = g.index, m = src.matrixWorld, nt = idx.count / 3;
    const A = new T.Vector3(), B = new T.Vector3(), C = new T.Vector3();
    const seen = new Set(), camPts = [];
    for (let t = 0; t < nt; t++) {
      A.fromBufferAttribute(pos, idx.getX(t * 3)).applyMatrix4(m);
      B.fromBufferAttribute(pos, idx.getX(t * 3 + 1)).applyMatrix4(m);
      C.fromBufferAttribute(pos, idx.getX(t * 3 + 2)).applyMatrix4(m);
      if (!(inR(A) && inR(B) && inR(C))) continue;
      for (const p of [A.clone(), B.clone(), C.clone(), A.clone().add(B).multiplyScalar(0.5), A.clone().add(B).add(C).multiplyScalar(1 / 3)]) {
        const k = `${Math.round(p.x / 0.005)},${Math.round(p.y / 0.005)},${Math.round(p.z / 0.005)}`;
        if (seen.has(k)) continue; seen.add(k); camPts.push(p);
      }
    }

    const CELL = 0.02;
    const grid = new Map();
    for (const p of camPts) {
      const k = `${Math.floor(p.x / CELL)},${Math.floor(p.y / CELL)},${Math.floor(p.z / CELL)}`;
      let arr = grid.get(k); if (!arr) { arr = []; grid.set(k, arr); } arr.push(p);
    }

    const w = v.root.getObjectByName('IRB_J4_WRIST');
    const wLocal = sample(w, 0.006, false);
    const wMat0 = w.matrixWorld.clone();

    const tmp = new T.Vector3();
    function clearance(mat) {
      let best = 9, at = null;
      for (const lp of wLocal) {
        tmp.copy(lp).applyMatrix4(mat);
        const cx = Math.floor(tmp.x / CELL), cy = Math.floor(tmp.y / CELL), cz = Math.floor(tmp.z / CELL);
        for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) {
          const arr = grid.get(`${cx + dx},${cy + dy},${cz + dz}`);
          if (!arr) continue;
          for (const cp of arr) {
            const d2 = (cp.x - tmp.x) ** 2 + (cp.y - tmp.y) ** 2 + (cp.z - tmp.z) ** 2;
            if (d2 < best) { best = d2; at = [+cp.x.toFixed(3), +cp.y.toFixed(3), +cp.z.toFixed(3)]; }
          }
        }
      }
      return { d: +(Math.sqrt(best) * 1000).toFixed(1), at };
    }

    const tcp = a.gripPoint().clone();
    const base = a.rigs.J1.getWorldPosition(new T.Vector3());
    const u = new T.Vector2(tcp.x - base.x, tcp.z - base.z).normalize();
    const axis = new T.Vector3(u.y, 0, -u.x).normalize();

    const rows = [];
    for (const sign of [-1, 1]) {
      for (const deg of [0, 1, 2, 3, 4, 5, 6, 8, 10, 12, 14, 16]) {
        const th = deg * Math.PI / 180 * sign;
        const rot = new T.Matrix4().makeRotationAxis(axis, -th);
        const mat = new T.Matrix4().makeTranslation(tcp.x, tcp.y, tcp.z)
          .multiply(rot)
          .multiply(new T.Matrix4().makeTranslation(-tcp.x, -tcp.y, -tcp.z))
          .multiply(wMat0);
        rows.push({ sign, deg, ...clearance(mat) });
      }
    }
    return { rows, nCam: camPts.length, nW: wLocal.length, tcp: tcp.toArray().map(n => +n.toFixed(3)) };
  });

  console.log('摄像头点', out.nCam, '腕点', out.nW, 'TCP', JSON.stringify(out.tcp));
  for (const sign of [-1, 1]) {
    console.log(sign < 0 ? '\n方向 A（工具上端向 −u 倾，probe142k 那个方向）：' : '\n方向 B（工具上端向 +u 倾，钟罩下沿往外让）：');
    out.rows.filter(r => r.sign === sign).forEach(r => console.log(`  ${String(r.deg).padStart(2)}°  ${String(r.d).padStart(7)} mm  @ ${JSON.stringify(r.at)}`));
  }
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
