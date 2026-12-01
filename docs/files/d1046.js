/**
 * 从铸件**网格顶点**做 PCA，量「大臂轴线 / 小臂轴线」的真实方向，别再依赖 RIG 原点
 * （J3 / J4 / J5 的原点未必都在铸件轴线上，之前用不同两点量出的肘角在 84.6°/95.4° 之间跳）。
 *
 * 输出：
 *   ① 两段铸件主轴的 3D 夹角（真实肘角）、各自相对水平的倾角、水平方位；
 *   ② L 形平面（小臂轴 × 法兰轴）的法线方位，与相机水平方位之差；
 *   ③ 把两条轴线投影到屏幕，量屏幕上的夹角（用户实际看到的角）。
 */
const puppeteer = require('puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = process.cwd();
const PORT = 9497;
const MIME = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css',
  '.glb': 'model/gltf-binary', '.wasm': 'application/wasm',
  '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml',
};
const srv = http.createServer((q, r) => {
  let u = decodeURIComponent(q.url.split('?')[0]);
  if (u === '/') u = '/index.html';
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
  await pg.setViewport({ width: 1500, height: 900 });
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 1500));

  const out = await pg.evaluate(() => {
    const T = window.__THREE, v = window.__twin, fa = v.flowAction, D = 180 / Math.PI;

    // 采样某个 rig 下的全部网格顶点（世界坐标）
    const vertsOf = (rigName) => {
      const rig = fa.rigs[rigName] || v.root.getObjectByName('RIG_' + rigName);
      const pts = [];
      rig.updateWorldMatrix(true, true);
      rig.traverse(k => {
        if (!k.isMesh) return;
        const pos = k.geometry.attributes.position;
        const step = Math.max(1, Math.floor(pos.count / 6000));
        for (let i = 0; i < pos.count; i += step) {
          pts.push(new T.Vector3().fromBufferAttribute(pos, i).applyMatrix4(k.matrixWorld));
        }
      });
      return { pts, meshCount: (() => { let n = 0; rig.traverse(k => { if (k.isMesh) n++; }); return n; })() };
    };
    // PCA 主轴
    const pca = (pts) => {
      const c = new T.Vector3();
      pts.forEach(p => c.add(p)); c.multiplyScalar(1 / pts.length);
      let xx = 0, xy = 0, xz = 0, yy = 0, yz = 0, zz = 0;
      for (const p of pts) {
        const dx = p.x - c.x, dy = p.y - c.y, dz = p.z - c.z;
        xx += dx * dx; xy += dx * dy; xz += dx * dz; yy += dy * dy; yz += dy * dz; zz += dz * dz;
      }
      const n = pts.length;
      const M = [[xx / n, xy / n, xz / n], [xy / n, yy / n, yz / n], [xz / n, yz / n, zz / n]];
      // 幂迭代求最大特征向量
      let vec = new T.Vector3(1, 0.3, 0.7).normalize();
      for (let i = 0; i < 200; i++) {
        const nx = M[0][0] * vec.x + M[0][1] * vec.y + M[0][2] * vec.z;
        const ny = M[1][0] * vec.x + M[1][1] * vec.y + M[1][2] * vec.z;
        const nz = M[2][0] * vec.x + M[2][1] * vec.y + M[2][2] * vec.z;
        vec = new T.Vector3(nx, ny, nz).normalize();
      }
      return { axis: vec, center: c, n };
    };

    fa.setPose({ j1: fa.rigs.J1.rotation.y, j2: 0, j3: 0, j5: Math.PI / 2 });
    v.root.updateMatrixWorld(true);

    const up = vertsOf('J2');     // 大臂
    const fo = vertsOf('J3');     // 小臂
    const A = pca(up.pts), F = pca(fo.pts);
    // 主轴符号对齐（大臂朝上、小臂朝外）
    if (A.axis.y < 0) A.axis.negate();
    const base = fa.rigs.J1.getWorldPosition(new T.Vector3());
    if ((F.axis.x * (F.center.x - base.x) + F.axis.z * (F.center.z - base.z)) < 0) F.axis.negate();

    const toolAxis = new T.Vector3()
      .subVectors(fa.rigs.J6.getWorldPosition(new T.Vector3()), fa.rigs.J5.getWorldPosition(new T.Vector3()))
      .normalize();
    if (toolAxis.y > 0) toolAxis.negate();         // 朝下

    const cam = v.camera.position;
    const camAz = Math.atan2(cam.z - base.z, cam.x - base.x) * D;
    const nrm = new T.Vector3().crossVectors(F.axis, toolAxis).normalize();
    const nrmAz = Math.atan2(nrm.z, nrm.x) * D;

    // 屏幕投影：沿两条主轴各取长 1 的线段，量投影夹角
    const toPx = pt => { const q = pt.clone().project(v.camera); return new T.Vector2((q.x * .5 + .5) * 1500, (1 - (q.y * .5 + .5)) * 900); };
    const e1 = A.center.clone(), e2 = A.center.clone().addScaledVector(A.axis, 0.4);
    const e3 = F.center.clone(), e4 = F.center.clone().addScaledVector(F.axis, 0.4);
    const p1 = toPx(e1), p2 = toPx(e2), p3 = toPx(e3), p4 = toPx(e4);
    const screenAng = p2.clone().sub(p1).angleTo(p4.clone().sub(p3)) * D;

    // 屏幕上的倾角（相对画面水平/竖直）
    const scrub = (p, q) => { const d = q.clone().sub(p); return { deg: Math.atan2(-d.y, d.x) * D, len: d.length() }; };
    const upScr = scrub(p1, p2), foScr = scrub(p3, p4);

    return {
      upper: { tiltFromHoriz: +(90 - Math.acos(Math.abs(A.axis.y)) * D).toFixed(2), az: +Math.atan2(A.axis.z, A.axis.x).toFixed(2), y: +A.axis.y.toFixed(4), n: up.n, meshes: up.meshCount },
      fore: { tiltFromHoriz: +(Math.asin(F.axis.y) * D).toFixed(2), az: +Math.atan2(F.axis.z, F.axis.x).toFixed(2), y: +F.axis.y.toFixed(4), n: fo.n, meshes: fo.meshCount },
      angle3D: +(A.axis.angleTo(F.axis) * D).toFixed(2),
      toolAz: +Math.atan2(toolAxis.z, toolAxis.x).toFixed(2),
      nrmAz: +nrmAz.toFixed(2), nrmY: +nrm.y.toFixed(4), camAz: +camAz.toFixed(3),
      nrmCamDiff: +Math.abs(((nrmAz - camAz + 540) % 360) - 180).toFixed(2),
      screenAng: +screenAng.toFixed(2),
      upScrDeg: +upScr.deg.toFixed(2), upScrLen: +upScr.len.toFixed(1),
      foScrDeg: +foScr.deg.toFixed(2), foScrLen: +foScr.len.toFixed(1),
    };
  });

  console.log(JSON.stringify(out, null, 1));
  await b.close();
  srv.close();
})();
