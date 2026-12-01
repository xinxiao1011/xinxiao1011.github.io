/* 第 142 轮 · 孤立件对照图
 *   深蓝 = IRB_J4_WRIST（腕部钟形罩）  红色 = 摄像头 1 安装座（转位后位置）  浅灰 = 立柱
 *   同时出 after / before 两态，机位完全一致；before 由同一批三角形反向转 +90° 得到。
 */
const puppeteer = require('puppeteer-core');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = process.cwd(); const PORT = 9750;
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

/* 转位后的安装座框（{x 1.070~1.280, z 0.680~0.970} 是原 ROI 转 −90° 的像） */
const BOX = { x0: 1.062, x1: 1.288, y0: 2.528, y1: 2.872, z0: 0.672, z1: 0.978 };

(async () => {
  await new Promise(r => srv.listen(PORT, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', args: ['--no-sandbox', '--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'],
    protocolTimeout: 600000,
  });
  const pg = await b.newPage();
  await pg.setViewport({ width: 980, height: 760, deviceScaleFactor: 1 });
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 1800));

  await pg.evaluate((BOX) => {
    const v = window.__twin, T = window.__THREE, a = v.flowAction;
    a.trigger(); for (let i = 0; i < 2022; i++) a.update(1 / 60);
    a.stop();                                  /* 冻结：否则主循环会继续推进，机位对不上 */
    v.scene.updateMatrixWorld(true);
    try { v.labelsVisible = false; if (v.labelLayer) v.labelLayer.style.display = 'none'; } catch (e) {}
    document.querySelectorAll('.topbar, .panel, .footer, .stage > *, .action-toast, #overlay, .card-info, .dock, .toolbar').forEach(e => {
      if (e.tagName !== 'CANVAS' && !e.querySelector('canvas')) e.style.display = 'none';
    });
    const cv = v.renderer.domElement;
    Object.assign(cv.style, { position: 'fixed', left: '0', top: '0', width: '100vw', height: '100vh', zIndex: '0' });
    v.renderer.setSize(window.innerWidth, window.innerHeight, false);
    v.scene.background = new T.Color(0xf2f5f8);

    const inB = p => p.x > BOX.x0 && p.x < BOX.x1 && p.y > BOX.y0 && p.y < BOX.y1 && p.z > BOX.z0 && p.z < BOX.z1;
    const inG = p => p.x > 1.115 && p.x < 1.225 && p.y > 1.95 && p.y < 3.35 && p.z > 0.705 && p.z < 0.815;   // 立柱
    const A = new T.Vector3(), Bv = new T.Vector3(), C = new T.Vector3();

    /* --- 收集：red = 安装座 3 顶点全在框内；grey = 立柱任一顶点在框内 --- */
    const red = [], grey = [];
    v.scene.traverse(o => {
      if (!o.isMesh || !o.visible || !/结构铝/.test(o.name)) return;
      const g = o.geometry, pos = g.attributes.position, idx = g.index, m = o.matrixWorld;
      if (!idx) return;
      for (let i = 0; i < idx.count; i += 3) {
        A.fromBufferAttribute(pos, idx.getX(i)).applyMatrix4(m);
        Bv.fromBufferAttribute(pos, idx.getX(i + 1)).applyMatrix4(m);
        C.fromBufferAttribute(pos, idx.getX(i + 2)).applyMatrix4(m);
        if (inB(A) && inB(Bv) && inB(C)) red.push(A.x, A.y, A.z, Bv.x, Bv.y, Bv.z, C.x, C.y, C.z);

      }
    });
    const mk = (arr, color) => {
      const geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.Float32BufferAttribute(arr, 3));
      geo.computeVertexNormals();
      const m = new T.Mesh(geo, new T.MeshStandardMaterial({ color, metalness: 0.15, roughness: 0.55, side: T.DoubleSide }));
      v.scene.add(m); return m;
    };
    const gRed = new T.BufferGeometry();
    gRed.setAttribute('position', new T.Float32BufferAttribute(red, 3));
    gRed.computeVertexNormals();
    const redMesh = new T.Mesh(gRed, new T.MeshStandardMaterial({ color: 0xe8402f, metalness: 0.1, roughness: 0.6, side: T.DoubleSide }));
    v.scene.add(redMesh);
    const greyMesh = null;

    /* 除「腕罩 / 红件 / 灰件」外全部隐藏 —— 注意结构铝整批必须藏，否则整厂机架都会压在前面 */
    v.scene.traverse(o => {
      if (!o.isMesh) return;
      if (o === redMesh) return;
      if (o.name === 'IRB_J4_WRIST') {
        o.visible = true;
        o.material = new T.MeshStandardMaterial({ color: 0x2f4358, metalness: 0.25, roughness: 0.45, side: T.DoubleSide });
        return;
      }
      o.visible = false;
    });
    window.__redMesh = redMesh;
    window.__dims = { red: red.length / 9 };
  }, BOX);

  /* 自动取景：靶＝腕罩包围盒中心，距离按半径算，三个方位 */
  const shots = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE;
    const w = v.scene.getObjectByName('IRB_J4_WRIST');
    const bb = new T.Box3().setFromObject(w);
    bb.union(new T.Box3().setFromObject(window.__redMesh));      /* 取景框＝腕罩 ∪ 安装座 */
    const c = bb.getCenter(new T.Vector3()), s = bb.getSize(new T.Vector3());
    const R = Math.max(s.x, s.y, s.z) / 2, d = R * 4.3, EL = 22 * Math.PI / 180;
    return [25, 70, 115, 160].map(az => {
      const t = az * Math.PI / 180;
      return ['az' + az,
        [+(c.x + d * Math.cos(EL) * Math.cos(t)).toFixed(2), +(c.y + d * Math.sin(EL)).toFixed(2), +(c.z + d * Math.cos(EL) * Math.sin(t)).toFixed(2)],
        [+c.x.toFixed(2), +c.y.toFixed(2), +c.z.toFixed(2)], 32];
    });
  });

  const dims = await pg.evaluate(() => window.__dims);
  console.log('红件三角形 ' + dims.red);

  for (const [tag, pos, tgt, fov] of shots) {
    await pg.evaluate(({ pos, tgt, fov }) => {
      const v = window.__twin, T = window.__THREE;
      v.controls.enabled = false; v.camera.up.set(0, 1, 0);
      v.camera.position.set(...pos); v.camera.lookAt(new T.Vector3(...tgt));
      v.camera.fov = fov; v.camera.updateProjectionMatrix();
      v.controls.target.set(...tgt); v.camera.updateMatrixWorld(true);
    }, { pos, tgt, fov });
    await new Promise(r => setTimeout(r, 380));
    await pg.screenshot({ path: path.join(ROOT, OUT, `iso_${tag}_after.png`) });
  }

  /* 反向：把红件的顶点绕同一轴转 +90° */
  const back = await pg.evaluate(() => {
    const T = window.__THREE, redMesh = window.__redMesh;
    const pos = redMesh.geometry.attributes.position;
    const CX = 1.170, CZ = 0.760;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i);
      pos.setX(i, CX - (z - CZ));
      pos.setZ(i, CZ + (x - CX));
    }
    pos.needsUpdate = true;
    redMesh.geometry.computeBoundingBox(); redMesh.geometry.computeBoundingSphere();
    const bb = redMesh.geometry.boundingBox;
    const f = n => +n.toFixed(3);
    return [f(bb.min.x), f(bb.min.y), f(bb.min.z), f(bb.max.x), f(bb.max.y), f(bb.max.z)];
  });
  console.log('还原后红件包围盒 ' + JSON.stringify(back) + '（应为 0.974,2.581,0.700 ~ 1.197,2.819,0.820）');

  for (const [tag, pos, tgt, fov] of shots) {
    await pg.evaluate(({ pos, tgt, fov }) => {
      const v = window.__twin, T = window.__THREE;
      v.camera.position.set(...pos); v.camera.lookAt(new T.Vector3(...tgt));
      v.camera.fov = fov; v.camera.updateProjectionMatrix();
      v.controls.target.set(...tgt); v.camera.updateMatrixWorld(true);
    }, { pos, tgt, fov });
    await new Promise(r => setTimeout(r, 380));
    await pg.screenshot({ path: path.join(ROOT, OUT, `iso_${tag}_before.png`) });
  }
  console.log('ok');
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
