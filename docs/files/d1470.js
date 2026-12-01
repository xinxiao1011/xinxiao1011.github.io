/* 第 159 轮 i：在红盒体"朝向相机的那一面"上取一个三角面中心做真实点选 */
const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'], protocolTimeout: 900000 });
  const pg = await b.newPage(); await pg.setViewport({ width: 1500, height: 900 });
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await new Promise(r => setTimeout(r, 1500));
  const out = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, R = n => +n.toFixed(4);
    v._autoFrame = false; v.controls.enabled = false;
    v.camera.fov = 30; v.camera.updateProjectionMatrix();
    v.camera.position.set(0.88, 2.30, 0.62);
    v.controls.target.set(1.235, 2.10, 0.02);
    v.camera.lookAt(v.controls.target); v.controls.update(); v.camera.updateMatrixWorld(true);
    v.scene.updateMatrixWorld(true);
    const o = v.scene.getObjectByName('流程盒_盒体');
    const g = o.geometry, pos = g.attributes.position, nor = g.attributes.normal, idx = g.index;
    const tri = idx ? idx.count / 3 : pos.count / 3;
    const m = o.matrixWorld, nm = new T.Matrix3().getNormalMatrix(m);
    const cam = v.camera.position;
    const a = new T.Vector3(), bb = new T.Vector3(), c = new T.Vector3(), n = new T.Vector3();
    let best = null;
    for (let t = 0; t < tri; t++) {
      const i0 = idx ? idx.getX(t * 3) : t * 3, i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1, i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
      a.fromBufferAttribute(pos, i0).applyMatrix4(m); bb.fromBufferAttribute(pos, i1).applyMatrix4(m); c.fromBufferAttribute(pos, i2).applyMatrix4(m);
      n.fromBufferAttribute(nor, i0).applyMatrix3(nm).normalize();
      const cen = new T.Vector3().add(a).add(bb).add(c).multiplyScalar(1 / 3);
      const toCam = cam.clone().sub(cen).normalize();
      const facing = n.dot(toCam);
      if (Math.abs(n.y) > 0.5) continue;          // 跳过顶/底
      if (facing < 0.55) continue;                // 只看正对相机的侧面
      if (!best || facing > best.facing) best = { facing, cen: cen.clone(), n: n.clone(), y: R(cen.y) };
    }
    if (!best) return { err: 'no face' };
    // 该面中心朝相机方向偏 2 mm，投影成像素，再从相机回打
    const target = best.cen.clone().addScaledVector(best.n, 0.002);
    const p = target.clone().project(v.camera);
    const px = Math.round((p.x + 1) / 2 * window.innerWidth), py = Math.round((1 - p.y) / 2 * window.innerHeight);
    const rc = new T.Raycaster();
    rc.setFromCamera(new T.Vector2((px / window.innerWidth) * 2 - 1, -((py / window.innerHeight) * 2 - 1)), v.camera);
    const hits = rc.intersectObjects(v.meshes, false).slice(0, 3).map(h => ({ n: h.object.name, d: R(h.distance), col: h.object.material.color && '#' + h.object.material.color.getHexString() }));
    return { face: best, target: [R(target.x), R(target.y), R(target.z)], px, py, hits };
  });
  console.log(JSON.stringify(out, null, 1));
  await b.close();
})();
