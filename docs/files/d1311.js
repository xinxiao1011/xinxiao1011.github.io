/* 第 142 轮 · 探针 M：把区域内可见件的三角面抽成小网格，再逐格扫「摄像头最外 x / 腕部最外 x」
 *   —— 直接对 46 万面的批次打射线太慢，先抽区域（离心 6 cm）内的小三角形汤。
 */
const puppeteer = require('puppeteer-core');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = process.cwd(); const PORT = 9727;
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

    const R = new T.Box3(new T.Vector3(0.90, 2.46, 0.60), new T.Vector3(1.28, 2.90, 0.94));
    const wristRoot = v.root.getObjectByName('IRB_J4_WRIST');
    const inWrist = (o) => { let p = o; while (p) { if (p === wristRoot) return true; p = p.parent; } return false; };

    /* 抽出区域内三角面（按来源分两组） */
    function extract(pred) {
      const verts = [];
      v.scene.traverse(o => {
        if (!o.isMesh || !o.visible || !pred(o)) return;
        const g = o.geometry, pos = g.attributes.position, idx = g.index, m = o.matrixWorld;
        const nt = idx ? idx.count / 3 : pos.count / 3;
        const A = new T.Vector3(), B = new T.Vector3(), C = new T.Vector3();
        for (let t = 0; t < nt; t++) {
          const i0 = idx ? idx.getX(t * 3) : t * 3, i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1, i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
          A.fromBufferAttribute(pos, i0).applyMatrix4(m);
          B.fromBufferAttribute(pos, i1).applyMatrix4(m);
          C.fromBufferAttribute(pos, i2).applyMatrix4(m);
          if (R.containsPoint(A) || R.containsPoint(B) || R.containsPoint(C)) { verts.push(A.x, A.y, A.z, B.x, B.y, B.z, C.x, C.y, C.z); }
        }
      });
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(verts, 3));
      g.computeVertexNormals();
      const mesh = new T.Mesh(g, new T.MeshBasicMaterial());
      mesh.name = '__probe';
      return { mesh, n: verts.length / 9 };
    }

    /* 六轴臂整机（IRB_*）都算「腕部一侧」；其余可见件才是障碍 */
    const camSet = extract(o => !/^IRB_/.test(o.name));
    const wristSet = extract(o => /^IRB_/.test(o.name));

    const ray = new T.Raycaster();
    const from = new T.Vector3(1.45, 0, 0), dir = new T.Vector3(-1, 0, 0);
    const hitX = (m, y, z) => {
      from.y = y; from.z = z; ray.set(from, dir); ray.far = 0.9;
      const hs = ray.intersectObject(m, false);
      return hs.length ? 1.45 - hs[0].distance : null;
    };

    const rows = [];
    let worst = 0, worstAt = null, nOv = 0, nBoth = 0;
    for (let y = 2.50; y <= 2.88; y += 0.01) {
      let line = '';
      for (let z = 0.66; z <= 0.90; z += 0.01) {
        const c = hitX(camSet.mesh, y, z);
        const w = hitX(wristSet.mesh, y, z);
        if (c === null || w === null) { line += (w !== null ? 'w' : (c !== null ? 'c' : ' ')); continue; }
        nBoth++;
        const ov = w - c;
        if (ov > 0.002) { nOv++; if (ov > worst) { worst = ov; worstAt = { y: +y.toFixed(3), z: +z.toFixed(3), cam: +c.toFixed(3), wr: +w.toFixed(3) }; } line += '#'; }
        else if (ov > -0.01) line += '+';
        else line += '.';
      }
      rows.push({ y: +y.toFixed(2), line });
    }
    return { rows, nOv, nBoth, worst: +(worst * 1000).toFixed(1), worstAt, nCam: camSet.n, nW: wristSet.n };
  });

  console.log(`区域内三角面：摄像头侧 ${out.nCam}、腕部 ${out.nW}；两边都命中的格 ${out.nBoth}`);
  console.log(`腕部越过摄像头的格 ${out.nOv}，最深 ${out.worst} mm @ ${JSON.stringify(out.worstAt)}`);
  console.log('  # = 越界   + = 间隙<10mm   . = 明确有空隙');
  console.log('   y\\z   0.66 → 0.90（1cm/格）');
  out.rows.forEach(r => console.log(`  ${r.y.toFixed(2)}  ${r.line}`));
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
