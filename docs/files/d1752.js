/* 第 142 轮 · 出图：把那块「铝型材盒子」（x 1.00~1.20 / y 2.58~2.82 / z 0.70~0.82）单独抽出来染红
 *
 * 目的：弄清它到底是什么（摄像头外壳？支架？横梁？），以及它和腕部到底怎么咬合的。
 * 做法：把 BATCH_新_结构铝 里三个顶点都落在该区域内的三角形抠出来，另建一个红色 mesh；
 *       其余场景全部隐藏，只留「腕部白 + 这块红」，从四个方位出图。
 */
const puppeteer = require('puppeteer-core');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = process.cwd(); const PORT = 9738;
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
  await pg.setViewport({ width: 900, height: 700, deviceScaleFactor: 1 });
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 1800));

  const info = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, a = v.flowAction;
    a.trigger();
    for (let i = 0; i < 2022; i++) a.update(1 / 60);
    v.scene.updateMatrixWorld(true);

    const ROI = { x: [0.98, 1.25], y: [2.54, 2.86], z: [0.66, 0.86] };
    const inR = (p) => p.x > ROI.x[0] && p.x < ROI.x[1] && p.y > ROI.y[0] && p.y < ROI.y[1] && p.z > ROI.z[0] && p.z < ROI.z[1];

    let src = null;
    v.scene.traverse(o => { if (o.isMesh && /结构铝/.test(o.name || '')) src = o; });
    const g = src.geometry, pos = g.attributes.position, idx = g.index;
    const nt = idx.count / 3;
    const A = new T.Vector3(), B = new T.Vector3(), C = new T.Vector3();
    const verts = [];
    let nTri = 0;
    for (let t = 0; t < nt; t++) {
      const i0 = idx.getX(t * 3), i1 = idx.getX(t * 3 + 1), i2 = idx.getX(t * 3 + 2);
      A.fromBufferAttribute(pos, i0); B.fromBufferAttribute(pos, i1); C.fromBufferAttribute(pos, i2);
      if (!(inR(A) && inR(B) && inR(C))) continue;
      nTri++;
      verts.push(A.x, A.y, A.z, B.x, B.y, B.z, C.x, C.y, C.z);
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(verts, 3));
    geo.computeVertexNormals();
    const red = new T.MeshStandardMaterial({ color: 0xe8352b, metalness: 0.1, roughness: 0.55, side: T.DoubleSide });
    const piece = new T.Mesh(geo, red);
    piece.name = 'DEBUG_PIECE';
    v.scene.add(piece);

    /* 全场保留，只把非机器人件压暗，红块跳出来 */
    v.scene.traverse(o => {
      if (o.isMesh && o !== piece && !/^IRB_/.test(o.name || '') && o.material && o.material.color) {
        o.material = o.material.clone();
        o.material.color.multiplyScalar(0.55);
      }
    });
    /* 机器人其它段（大臂/小臂）也留着，方便判断方位，但调暗 */
    const labels = document.getElementById('labels'); if (labels) labels.style.display = 'none';
    document.querySelectorAll('.label-layer,.hud,.toolbar,.card-info,#vision-panel').forEach(e => e.style.display = 'none');

    const bb = new T.Box3().setFromBufferAttribute(geo.attributes.position);
    return { nTri, bb: [bb.min.toArray().map(n => +n.toFixed(3)), bb.max.toArray().map(n => +n.toFixed(3))], wc: a.rigs.J4.getWorldPosition(new T.Vector3()).toArray().map(n => +n.toFixed(3)) };
  });
  console.log(JSON.stringify(info));

  const shots = [
    ['pz', [0.10, 2.95, 1.95], [1.00, 2.62, 0.76]],
    ['mz', [0.10, 2.95, -0.45], [1.00, 2.62, 0.76]],
    ['px', [2.10, 2.95, 0.76], [1.05, 2.62, 0.76]],
    ['top', [1.00, 3.60, 0.78], [1.00, 2.60, 0.78]],
  ];
  for (const [tag, pos, tgt] of shots) {
    await pg.evaluate(({ pos, tgt }) => {
      const v = window.__twin, T = window.__THREE;
      v.controls.enabled = false;
      v.camera.up.set(0, 1, 0);
      v.camera.position.set(pos[0], pos[1], pos[2]);
      v.camera.lookAt(new T.Vector3(tgt[0], tgt[1], tgt[2]));
      v.camera.fov = 42; v.camera.updateProjectionMatrix();
      v.controls.target.set(tgt[0], tgt[1], tgt[2]);
      v.camera.updateMatrixWorld(true);
    }, { pos, tgt });
    await new Promise(r => setTimeout(r, 320));
    await pg.screenshot({ path: path.join(ROOT, OUT, `k_${tag}.png`) });
  }
  console.log('ok');
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
