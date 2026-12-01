/* 第 142 轮 · 探针 Q：腕部「锥面」到底是不是绕工具轴对称 + 当前姿态各关节角
 *
 * 输出：
 *   ① 关节角 j1..j6（从 rigs 的局部四元数反算）
 *   ② 工具轴方向（J6 世界 z 轴）
 *   ③ 腕部三角面按世界 y 分 20 mm 带：半径 min/max（相对工具轴）、最大半径处的方位角
 *      —— 若是「绕轴对称」则各带半径 min≈max，最大半径的方位角随机；
 *         若「偏向某一侧」则 min/max 差很大，最大半径方位角集中在同一方向。
 */
const puppeteer = require('puppeteer-core');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = process.cwd(); const PORT = 9731;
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

  const out = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, a = v.flowAction;
    a.trigger();
    for (let i = 0; i < 2013; i++) a.update(1 / 60);
    v.scene.updateMatrixWorld(true);

    const deg = (q, axis) => +(q.angleTo(new T.Quaternion()) * 180 / Math.PI).toFixed(2);
    const ang = (rig, axisVec) => {
      /* 从 rig 的局部四元数拿到绕某轴的角度（setPose 里都是单轴旋转） */
      const e = new T.Euler().setFromQuaternion(rig.quaternion, 'XYZ');
      return { x: +(e.x * 180 / Math.PI).toFixed(2), y: +(e.y * 180 / Math.PI).toFixed(2), z: +(e.z * 180 / Math.PI).toFixed(2) };
    };

    const j6q = a.rigs.J6.getWorldQuaternion(new T.Quaternion());
    const axis = new T.Vector3(0, 0, 1).applyQuaternion(j6q);
    const tcp = a.gripPoint().clone();
    const w = v.root.getObjectByName('IRB_J4_WRIST');

    const pos = w.geometry.attributes.position, idx = w.geometry.index, m = w.matrixWorld;
    const nt = idx ? idx.count / 3 : pos.count / 3;
    const A = new T.Vector3(), B = new T.Vector3(), C = new T.Vector3();
    const pts = [];
    for (let t = 0; t < nt; t++) {
      const i0 = idx ? idx.getX(t * 3) : t * 3, i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1, i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
      A.fromBufferAttribute(pos, i0).applyMatrix4(m);
      B.fromBufferAttribute(pos, i1).applyMatrix4(m);
      C.fromBufferAttribute(pos, i2).applyMatrix4(m);
      const g = A.clone().add(B).add(C).multiplyScalar(1 / 3);
      pts.push([g.x, g.y, g.z, (A.distanceTo(B) + B.distanceTo(C) + C.distanceTo(A)) / 3]);
    }

    /* 沿工具轴参数化：把点投到轴线上，得 t（距 TCP 的高度）与径向 r、方位角 */
    const rows = [];
    for (let y0 = 2.40; y0 < 3.0; y0 += 0.02) {
      const band = pts.filter(p => p[1] >= y0 && p[1] < y0 + 0.02);
      if (!band.length) continue;
      let rmax = 0, rmin = 9, amax = null, xmax = -9, xmin = 9, per = 0;
      for (const p of band) {
        const d = new T.Vector3(p[0] - tcp.x, p[1] - tcp.y, p[2] - tcp.z);
        const t = d.dot(axis);
        const rad = d.clone().addScaledVector(axis, -t).length();
        const azi = Math.atan2(p[2] - tcp.z, p[0] - tcp.x) * 180 / Math.PI;
        if (rad > rmax) { rmax = rad; amax = azi; }
        if (rad < rmin) rmin = rad;
        xmax = Math.max(xmax, p[0]); xmin = Math.min(xmin, p[0]);
        per += p[3];
      }
      rows.push({
        y: +y0.toFixed(2), n: band.length,
        rmin: +(rmin * 1000).toFixed(0), rmax: +(rmax * 1000).toFixed(0),
        azi: amax === null ? null : +amax.toFixed(0),
        x: [+(xmin * 1000).toFixed(0), +(xmax * 1000).toFixed(0)],
      });
    }

    return {
      j1: ang(a.rigs.J1), j2: ang(a.rigs.J2), j3: ang(a.rigs.J3),
      j4: ang(a.rigs.J4), j5: ang(a.rigs.J5), j6: ang(a.rigs.J6),
      axis: axis.toArray().map(n => +n.toFixed(4)),
      tcp: tcp.toArray().map(n => +n.toFixed(3)),
      rows,
    };
  });

  console.log('关节角(局部欧拉 deg):', JSON.stringify({ j1: out.j1, j2: out.j2, j3: out.j3, j4: out.j4, j5: out.j5, j6: out.j6 }));
  console.log('工具轴', JSON.stringify(out.axis), ' TCP', JSON.stringify(out.tcp));
  console.log('\n  y     n   rmin   rmax   方位角   x范围(mm)');
  out.rows.forEach(r => console.log(` ${r.y.toFixed(2)}  ${String(r.n).padStart(4)} ${String(r.rmin).padStart(5)}  ${String(r.rmax).padStart(5)}   ${String(r.azi).padStart(5)}   ${JSON.stringify(r.x)}`));
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
