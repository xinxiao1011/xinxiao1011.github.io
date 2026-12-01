// 试验：把 工装71 正面沿法线 d>4mm、且在面板 2D 范围内的三角面删掉（旧 3 颗旋钮+凸起条带），看正面是否干净
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => { let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html'; fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); }); });
(async () => {
  await new Promise(r => server.listen(9266, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1000, height: 800 });
  await pg.goto('http://127.0.0.1:9266/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });

  const info = await pg.evaluate(() => {
    const THREE = window.__THREE, v = window.__twin;
    v.setAnimationPlaying(false); v.setAutoRotate(false); v.toggleLabels(false);
    document.querySelectorAll('.overlay').forEach(e => e.remove());
    const o = v.root.getObjectByName('工作台_工装71');
    const panel = v.scene.getObjectByName('HMI_PANEL');
    if (panel) panel.visible = false;

    const n = new THREE.Vector3(0, 0, 1).applyQuaternion(panel.quaternion).normalize();
    const ax = new THREE.Vector3(1, 0, 0).applyQuaternion(panel.quaternion).normalize();
    const ay = new THREE.Vector3(0, 1, 0).applyQuaternion(panel.quaternion).normalize();
    const c = new THREE.Vector3(); panel.getWorldPosition(c);

    o.updateWorldMatrix(true, false);
    const geo = o.geometry, pos = geo.attributes.position, idx = geo.index;
    const nTri = idx ? idx.count / 3 : pos.count / 3;
    const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), g = new THREE.Vector3();
    const t = i => [idx ? idx.getX(i * 3) : i * 3, idx ? idx.getX(i * 3 + 1) : i * 3 + 1, idx ? idx.getX(i * 3 + 2) : i * 3 + 2];

    // 统计：在 |u|<0.40, |w|<0.26 的正面区内，d 的分布
    const uu = [], ww = [];
    let keepTri = 0, delTri = 0;
    const kept = [];
    const lim = { u: 0.40, w: 0.26, d: 0.004 };
    for (let i = 0; i < nTri; i++) {
      const [a, b2, cc] = t(i);
      A.fromBufferAttribute(pos, a); B.fromBufferAttribute(pos, b2); C.fromBufferAttribute(pos, cc);
      g.copy(A).add(B).add(C).multiplyScalar(1 / 3).applyMatrix4(o.matrixWorld);
      const rel = g.clone().sub(c);
      const d = rel.dot(n), u = rel.dot(ax), w = rel.dot(ay);
      if (d > lim.d && Math.abs(u) < lim.u && Math.abs(w) < lim.w) { delTri++; continue; }
      keepTri++; kept.push(a, b2, cc);
    }

    // 重建几何
    const ng = new THREE.BufferGeometry();
    const np = new Float32Array(kept.length * 3), nn = new Float32Array(kept.length * 3), nd = new Float32Array(kept.length * 2);
    for (let i = 0; i < kept.length; i++) {
      const vi = kept[i];
      np[i * 3] = pos.getX(vi); np[i * 3 + 1] = pos.getY(vi); np[i * 3 + 2] = pos.getZ(vi);
      if (geo.attributes.normal) { nn[i * 3] = geo.attributes.normal.getX(vi); nn[i * 3 + 1] = geo.attributes.normal.getY(vi); nn[i * 3 + 2] = geo.attributes.normal.getZ(vi); }
      if (geo.attributes.uv) { nd[i * 2] = geo.attributes.uv.getX(vi); nd[i * 2 + 1] = geo.attributes.uv.getY(vi); }
    }
    ng.setAttribute('position', new THREE.BufferAttribute(np, 3));
    if (geo.attributes.normal) ng.setAttribute('normal', new THREE.BufferAttribute(nn, 3));
    if (geo.attributes.uv) ng.setAttribute('uv', new THREE.BufferAttribute(nd, 2));
    o.geometry = ng;
    ng.computeBoundingBox(); ng.computeBoundingSphere();

    // 材质换成独立 clone（原来是 143 个 mesh 共用的 新_深灰件）
    const mat = o.material.clone(); mat.color.setHex(0xe8e8e4); mat.roughness = 0.62; mat.metalness = 0.05;
    mat.name = 'HMI_白壳'; o.material = mat;

    const bx = new THREE.Box3().setFromObject(o);
    const ct = bx.getCenter(new THREE.Vector3());
    const d2 = new THREE.Vector3(0.831, 0.5562, 0).normalize();
    v.camera.fov = 26; v.camera.updateProjectionMatrix();
    v.camera.position.copy(ct).add(d2.multiplyScalar(2.2));
    v.controls.target.copy(ct); v.controls.update(); v.camera.updateMatrixWorld(true);

    v.root.traverse(x => { if (x.isMesh && x !== o) x.visible = false; });
    return { nTri, keepTri, delTri, verts: np.length / 3 };
  });
  console.log(JSON.stringify(info));
  await new Promise(r => setTimeout(r, 400));
  const el = await pg.$('canvas');
  await el.screenshot({ path: path.join(ROOT, '_checks', 'cut_test.png') });
  await b.close(); server.close();
})();
