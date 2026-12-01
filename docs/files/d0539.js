// 第 104 轮：给「吸盘轴附近、y>2.0790 的 BATCH 三角面」染红，出多角度图
// node tools/qa/_cup104_paint.js
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d);
  });
});
const wait = ms => new Promise(r => setTimeout(r, ms));
const OUT = path.join(ROOT, '_checks');
(async () => {
  await new Promise(r => server.listen(9333, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 600000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1100, height: 850 });
  const errs = []; pg.on('pageerror', e => errs.push('[pageerror] ' + e.message));
  await pg.goto('http://127.0.0.1:9333/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await wait(600);
  await pg.evaluate(() => {
    const st = document.createElement('style');
    st.textContent = '#app > *:not(#stage), #stage > *:not(canvas) { display:none !important; }';
    document.head.appendChild(st);
    const stage = document.getElementById('stage');
    if (stage) { stage.style.position = 'fixed'; stage.style.left = '0'; stage.style.top = '0'; stage.style.width = '1100px'; stage.style.height = '850px'; stage.style.zIndex = '1'; }
    const v = window.__twin; v.setAnimationPlaying(false); v.setAutoRotate(false);
    try { v.scene.traverse(o => { if (o.isCSS2DObject) o.visible = false; }); } catch (e) { }
    document.querySelectorAll('.overlay').forEach(e => e.remove());
    document.querySelectorAll('.label3d, .lb').forEach(e => { e.style.display = 'none'; });
  });

  const info = await pg.evaluate(() => {
    const THREE = window.__THREE, tw = window.__twin;
    tw.root.updateMatrixWorld(true);
    const AX = -0.4425, AZ = 0.871;
    const A = new THREE.Vector3(), Bv = new THREE.Vector3(), C = new THREE.Vector3(), V = new THREE.Vector3();
    const verts = []; const bb = new THREE.Box3(); let n = 0;
    tw.scene.traverse(o => {
      if (!o.isMesh || !/^BATCH_/.test(o.name)) return;
      const g = o.geometry, pos = g.attributes.position, idx = g.index; if (!idx) return;
      const m = o.matrixWorld;
      for (let i = 0; i < idx.count; i += 3) {
        A.fromBufferAttribute(pos, idx.getX(i)).applyMatrix4(m);
        Bv.fromBufferAttribute(pos, idx.getX(i + 1)).applyMatrix4(m);
        C.fromBufferAttribute(pos, idx.getX(i + 2)).applyMatrix4(m);
        V.set((A.x + Bv.x + C.x) / 3, (A.y + Bv.y + C.y) / 3, (A.z + Bv.z + C.z) / 3);
        if (V.y < 2.0792 || V.y > 2.0938) continue;
        if (Math.hypot(V.x - AX, V.z - AZ) > 0.110) continue;
        for (const p of [A, Bv, C]) { verts.push(p.x, p.y, p.z); bb.expandByPoint(p); }
        n++;
      }
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xff2d55, side: THREE.DoubleSide, visible: false }));
    mesh.name = 'DBG_RED'; mesh.renderOrder = 999;
    tw.scene.add(mesh);

    const vac = tw.flowAction.vac;
    vac.traverse(o => { if (o.isMesh) { o.material = new THREE.MeshBasicMaterial({ color: 0x00ff66, side: THREE.DoubleSide }); o.renderOrder = 998; } });
    tw.scene.traverse(o => {
      if (o.isMesh && /^BATCH_/.test(o.name)) {
        o.material = o.material.clone(); o.material.transparent = true; o.material.opacity = 0.42; o.material.depthWrite = false;
      }
    });
    return { n, bb: { x: [+bb.min.x.toFixed(4), +bb.max.x.toFixed(4)], y: [+bb.min.y.toFixed(4), +bb.max.y.toFixed(4)], z: [+bb.min.z.toFixed(4), +bb.max.z.toFixed(4)] } };
  });
  console.log('painted', info.n, JSON.stringify(info.bb));

  const cam = async (pos, tgt, fov) => {
    await pg.evaluate((pp, t, f) => {
      const v = window.__twin, c = v.camera;
      c.fov = f; c.updateProjectionMatrix();
      c.position.set(pp[0], pp[1], pp[2]);
      v.controls.target.set(t[0], t[1], t[2]); v.controls.update();
      c.lookAt(t[0], t[1], t[2]); c.updateMatrixWorld(true);
      v.renderer.render(v.scene, v.camera);
    }, pos, tgt, fov);
    await wait(320);
  };
  const shot = async n => { await pg.screenshot({ path: path.join(OUT, '_c104_' + n + '.png') }); };

  const C = [-0.4425, 2.02, 0.871];
  await cam([C[0] + 0.02, 1.60, C[2] + 0.03], [C[0], 2.05, C[2]], 26); await shot('under');
  await cam([C[0] + 0.16, 2.40, C[2] - 0.20], [C[0], 2.07, C[2]], 26); await shot('top');
  await cam([C[0] + 0.02, 2.03, C[2] - 0.42], [C[0], 2.03, C[2]], 26); await shot('side');
  await cam([C[0] + 0.42, 2.28, C[2] - 0.34], [C[0], 2.01, C[2]], 28); await shot('iso');
  if (errs.length) console.log(errs.join('\n'));
  await b.close(); server.close();
})();
