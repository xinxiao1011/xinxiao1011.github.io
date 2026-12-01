/* 第 142 轮 · 交付对照图：同一帧 / 同一机位，只把「摄像头 1 安装座」转回原位拍改前
 *
 * 反转变换与 viewer.js 的 #liftCamBracket 完全对称：
 *   原 ROI {x .960~1.250, y 2.530~2.870, z .660~.870} 绕 (1.170, 0.760) 转 −90° 后的位置是
 *   {x 1.070~1.280, z 0.680~0.970}；对这批三角形再转 +90° 即还原。
 *   「三个顶点全在框内」的判据相同 —— 竖直立柱的长三角形天然被排除（否则立柱会散架），
 *   变换面数应当正好回到 700 面 / 1332 顶点，这也是一个自检。
 */
const puppeteer = require('puppeteer-core');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = process.cwd(); const PORT = 9748;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm', '.json': 'application/json', '.png': 'image/png' };
const srv = http.createServer((q, r) => {
  let u = decodeURIComponent(q.url.split('?')[0]); if (u === '/') u = '/index.html';
  fs.readFile(path.join(ROOT, u), (e, d) => {
    if (e) { r.writeHead(404); return r.end('nf'); }
    r.writeHead(200, { 'Content-Type': MIME[path.extname(u)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    r.end(d);
  });
});
const OUT = 'tools/qa/_scratch/round142';
(async () => {
  await new Promise(r => srv.listen(PORT, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', args: ['--no-sandbox', '--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'],
    protocolTimeout: 600000,
  });
  const pg = await b.newPage();
  await pg.setViewport({ width: 1080, height: 760, deviceScaleFactor: 1 });
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 1800));

  /* 摆到改前最糟的那一帧（流程一 段8 帧2022），并清界面 */
  await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, a = v.flowAction;
    a.trigger(); for (let i = 0; i < 2022; i++) a.update(1 / 60);
    v.scene.updateMatrixWorld(true);
    try { v.labelsVisible = false; if (v.labelLayer) v.labelLayer.style.display = 'none'; } catch (e) {}
    ['#vision-panel', '.action-toast', '.card-info', '#docs', '.topbar', '.toolbar', '.dock', '.hud', '#left', '#right']
      .forEach(s => document.querySelectorAll(s).forEach(e => e.style.display = 'none'));
    const cv = v.renderer.domElement;
    cv.style.position = 'fixed'; cv.style.left = '0'; cv.style.top = '0';
    cv.style.width = '100vw'; cv.style.height = '100vh'; cv.style.zIndex = '0';
    v.renderer.setSize(window.innerWidth, window.innerHeight, false);
    v.scene.background = new T.Color(0xe9eef4);
  });

  const shots = [
    ['iso', [1.66, 3.16, 1.34], [1.04, 2.70, 0.78], 32],
    ['top', [0.98, 3.50, 1.34], [1.04, 2.66, 0.78], 27],
    ['close', [1.40, 2.88, 1.20], [1.07, 2.72, 0.80], 21],
  ];
  for (const [tag, pos, tgt, fov] of shots) {
    await pg.evaluate(({ pos, tgt, fov }) => {
      const v = window.__twin, T = window.__THREE;
      v.controls.enabled = false; v.camera.up.set(0, 1, 0);
      v.camera.position.set(...pos); v.camera.lookAt(new T.Vector3(...tgt));
      v.camera.fov = fov; v.camera.updateProjectionMatrix();
      v.controls.target.set(...tgt); v.camera.updateMatrixWorld(true);
    }, { pos, tgt, fov });
    await new Promise(r => setTimeout(r, 400));
    await pg.screenshot({ path: path.join(ROOT, OUT, `fx_${tag}_after.png`) });
  }

  /* 反转 —— 只动安装座 */
  const inv = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE;
    const B = { x0: 1.062, x1: 1.288, y0: 2.528, y1: 2.872, z0: 0.672, z1: 0.978 };
    const CX = 1.170, CZ = 0.760, CO = 0, SI = 1;   // θ = +90°
    const vv = new T.Vector3();
    let tris = 0, verts = 0;
    v.scene.updateMatrixWorld(true);
    v.scene.traverse(o => {
      if (!o.isMesh || !/^BATCH_/.test(o.name)) return;
      const g = o.geometry, pos = g.attributes.position, idx = g.index;
      if (!idx) return;
      const e = o.matrixWorld.elements;
      if (Math.abs(e[0] - 1) > 1e-6 || Math.abs(e[5] - 1) > 1e-6 || Math.abs(e[10] - 1) > 1e-6
        || Math.abs(e[12]) > 1e-6 || Math.abs(e[13]) > 1e-6 || Math.abs(e[14]) > 1e-6) return;
      const hit = new Set();
      for (let i = 0; i < idx.count; i += 3) {
        let ok = true;
        for (let k = 0; k < 3; k++) {
          vv.fromBufferAttribute(pos, idx.getX(i + k));
          if (vv.x < B.x0 || vv.x > B.x1 || vv.y < B.y0 || vv.y > B.y1 || vv.z < B.z0 || vv.z > B.z1) { ok = false; break; }
        }
        if (!ok) continue;
        tris++;
        for (let k = 0; k < 3; k++) hit.add(idx.getX(i + k));
      }
      for (const i of hit) {
        const x = pos.getX(i), z = pos.getZ(i);
        pos.setX(i, CX + (x - CX) * CO - (z - CZ) * SI);
        pos.setZ(i, CZ + (x - CX) * SI + (z - CZ) * CO);
      }
      if (hit.size) {
        pos.needsUpdate = true;
        g.computeBoundingBox(); g.computeBoundingSphere();
        verts += hit.size;
      }
    });
    return { tris, verts };
  });
  console.log('反转：' + inv.tris + ' 面 / ' + inv.verts + ' 顶点（应回到 700 / 1332）');

  for (const [tag, pos, tgt, fov] of shots) {
    await pg.evaluate(({ pos, tgt, fov }) => {
      const v = window.__twin, T = window.__THREE;
      v.camera.position.set(...pos); v.camera.lookAt(new T.Vector3(...tgt));
      v.camera.fov = fov; v.camera.updateProjectionMatrix();
      v.controls.target.set(...tgt); v.camera.updateMatrixWorld(true);
    }, { pos, tgt, fov });
    await new Promise(r => setTimeout(r, 400));
    await pg.screenshot({ path: path.join(ROOT, OUT, `fx_${tag}_before.png`) });
  }
  console.log('ok');
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
