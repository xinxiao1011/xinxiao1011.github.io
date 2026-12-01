const puppeteer = require('puppeteer-core');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = process.cwd(); const PORT = 9741;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm', '.json': 'application/json', '.png': 'image/png' };
const srv = http.createServer((q, r) => { let u = decodeURIComponent(q.url.split('?')[0]); if (u === '/') u = '/index.html';
  fs.readFile(path.join(ROOT, u), (e, d) => { if (e) { r.writeHead(404); return r.end('nf'); } r.writeHead(200, { 'Content-Type': MIME[path.extname(u)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); r.end(d); }); });
const OUT = 'tools/qa/_scratch/round142';
(async () => {
  await new Promise(r => srv.listen(PORT, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new',
    args: ['--no-sandbox', '--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'], protocolTimeout: 600000 });
  const pg = await b.newPage();
  await pg.setViewport({ width: 1000, height: 760, deviceScaleFactor: 1 });
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 1800));
  await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, a = v.flowAction;
    a.trigger(); for (let i = 0; i < 2022; i++) a.update(1 / 60);
    v.scene.updateMatrixWorld(true);
    try { v.labelsVisible = false; if (v.labelLayer) v.labelLayer.style.display = 'none'; } catch (e) {}
    ['#vision-panel', '.action-toast'].forEach(s => { const e = document.querySelector(s); if (e) e.style.display = 'none'; });
    v.renderer.setSize(window.innerWidth, window.innerHeight, false);
    const cv = v.renderer.domElement;
    cv.style.position = 'fixed'; cv.style.left = '0'; cv.style.top = '0';
    cv.style.width = '100vw'; cv.style.height = '100vh'; cv.style.zIndex = '0';
    v.scene.background = new T.Color(0xeef2f6);

    const ROI = { x: [0.96, 1.25], y: [2.54, 2.86], z: [0.66, 0.86] };
    const inR = (p) => p.x > ROI.x[0] && p.x < ROI.x[1] && p.y > ROI.y[0] && p.y < ROI.y[1] && p.z > ROI.z[0] && p.z < ROI.z[1];
    let src = null; v.scene.traverse(o => { if (o.isMesh && /结构铝/.test(o.name || '')) src = o; });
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
    const piece = new T.Mesh(geo, new T.MeshStandardMaterial({ color: 0xe8352b, metalness: 0.1, roughness: 0.6, side: T.DoubleSide }));
    v.scene.add(piece);
    v.scene.traverse(o => {
      if (!o.isMesh || o === piece) return;
      if (o.name === 'IRB_J4_WRIST') {
        o.material = new T.MeshStandardMaterial({ color: 0x2f4358, metalness: 0.2, roughness: 0.5 });
        return;
      }
      o.visible = false;
    });
    document.querySelectorAll('.panel,.topbar,.hud,.toolbar,#card-info,#docs,.dock').forEach(e => e.style.display = 'none');
  });
  const shots = [
    ['a', [0.55, 2.95, 1.55], [1.03, 2.68, 0.77], 30],
    ['b', [1.75, 2.85, 1.15], [1.05, 2.68, 0.77], 30],
    ['c', [1.03, 3.45, 0.80], [1.03, 2.68, 0.78], 26],
    ['d', [0.50, 2.62, 0.30], [1.03, 2.68, 0.77], 30],
  ];
  for (const [tag, pos, tgt, fov] of shots) {
    await pg.evaluate(({ pos, tgt, fov }) => {
      const v = window.__twin, T = window.__THREE;
      v.controls.enabled = false; v.camera.up.set(0, 1, 0);
      v.camera.position.set(...pos); v.camera.lookAt(new T.Vector3(...tgt));
      v.camera.fov = fov; v.camera.updateProjectionMatrix();
      v.controls.target.set(...tgt); v.camera.updateMatrixWorld(true);
    }, { pos, tgt, fov });
    await new Promise(r => setTimeout(r, 350));
    await pg.screenshot({ path: path.join(ROOT, OUT, `n_${tag}.png`) });
  }
  console.log('ok');
  await b.close(); srv.close();
})();
