/* 第 142 轮 · 出图 E2：只留「腕部 + 那块铝件」，四方位看清咬合关系 */
const puppeteer = require('puppeteer-core');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = process.cwd(); const PORT = 9739;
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
    headless: 'new',
    args: ['--no-sandbox', '--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'],
    protocolTimeout: 600000,
  });
  const pg = await b.newPage();
  await pg.setViewport({ width: 1000, height: 750, deviceScaleFactor: 1 });
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 1800));

  const info = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, a = v.flowAction;
    a.trigger();
    for (let i = 0; i < 2022; i++) a.update(1 / 60);
    v.scene.updateMatrixWorld(true);
    try { v.labelsVisible = false; if (v.labelLayer) v.labelLayer.style.display = 'none'; } catch (e) { }
    document.querySelectorAll('.hud,.toolbar,#card-info,#vision-panel,.label-layer').forEach(e => e.style.display = 'none');
    /* 全屏画布 */
    v.renderer.setSize(window.innerWidth, window.innerHeight, false);
    const cv = v.renderer.domElement;
    cv.style.position = 'fixed'; cv.style.left = '0'; cv.style.top = '0'; cv.style.width = '100vw'; cv.style.height = '100vh'; cv.style.zIndex = '0';

    const ROI = { x: [0.96, 1.25], y: [2.54, 2.86], z: [0.66, 0.86] };
    const inR = (p) => p.x > ROI.x[0] && p.x < ROI.x[1] && p.y > ROI.y[0] && p.y < ROI.y[1] && p.z > ROI.z[0] && p.z < ROI.z[1];
    let src = null;
    v.scene.traverse(o => { if (o.isMesh && /结构铝/.test(o.name || '')) src = o; });
    const g = src.geometry, pos = g.attributes.position, idx = g.index, nt = idx.count / 3;
    const A = new T.Vector3(), B = new T.Vector3(), C = new T.Vector3(), verts = [];
    for (let t = 0; t < nt; t++) {
      A.fromBufferAttribute(pos, idx.getX(t * 3)); B.fromBufferAttribute(pos, idx.getX(t * 3 + 1)); C.fromBufferAttribute(pos, idx.getX(t * 3 + 2));
      if (!(inR(A) && inR(B) && inR(C))) continue;
      verts.push(A.x, A.y, A.z, B.x, B.y, B.z, C.x, C.y, C.z);
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(verts, 3));
    geo.computeVertexNormals();
    const piece = new T.Mesh(geo, new T.MeshStandardMaterial({ color: 0xe8352b, metalness: 0.15, roughness: 0.5, side: T.DoubleSide }));
    piece.name = 'DEBUG_PIECE';
    v.scene.add(piece);

    /* 只留腕部（IRB_J4_WRIST）+ 红块；机器人其余件半透明保留，便于认方位 */
    v.scene.traverse(o => {
      if (!o.isMesh || o === piece) return;
      if (o.name === 'IRB_J4_WRIST') return;
      if (/^IRB_/.test(o.name || '')) {
        o.material = o.material.clone();
        o.material.transparent = true; o.material.opacity = 0.22; o.material.depthWrite = false;
        return;
      }
      o.visible = false;
    });
    return { nTri: verts.length / 9, wc: a.rigs.J4.getWorldPosition(new T.Vector3()).toArray().map(n => +n.toFixed(3)) };
  });
  console.log(JSON.stringify(info));

  const shots = [
    ['pz', [0.30, 3.05, 1.85], [1.02, 2.66, 0.78], 38],
    ['mz', [0.30, 3.05, -0.30], [1.02, 2.66, 0.78], 38],
    ['px', [2.05, 2.90, 0.80], [1.02, 2.66, 0.78], 38],
    ['top', [1.02, 3.60, 0.80], [1.02, 2.64, 0.79], 34],
    ['close', [0.72, 2.72, 1.20], [1.03, 2.63, 0.77], 40],
  ];
  for (const [tag, pos, tgt, fov] of shots) {
    await pg.evaluate(({ pos, tgt, fov }) => {
      const v = window.__twin, T = window.__THREE;
      v.controls.enabled = false;
      v.camera.up.set(0, 1, 0);
      v.camera.position.set(pos[0], pos[1], pos[2]);
      v.camera.lookAt(new T.Vector3(tgt[0], tgt[1], tgt[2]));
      v.camera.fov = fov; v.camera.updateProjectionMatrix();
      v.controls.target.set(tgt[0], tgt[1], tgt[2]);
      v.camera.updateMatrixWorld(true);
    }, { pos, tgt, fov });
    await new Promise(r => setTimeout(r, 340));
    await pg.screenshot({ path: path.join(ROOT, OUT, `m_${tag}.png`) });
  }
  console.log('ok');
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
