/* 第 161 轮 b：孤立渲染「工装49 / 工装20 / 工装66」候选挡板，从正面比形状 */
const puppeteer = require('puppeteer-core');
const DIR = 'tools/qa/_scratch/round160';
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'], protocolTimeout: 900000 });
  const pg = await b.newPage(); await pg.setViewport({ width: 1100, height: 700 });
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await new Promise(r => setTimeout(r, 1500));
  await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE;
    window.__tmp = [];
    for (const n of ['工作台_工装49', '工作台_工装20', '工作台_工装66', '工作台_工装14']) {
      const o = v.scene.getObjectByName(n), sp = o && o.userData && o.userData.batchSpan;
      if (!sp) continue;
      const bg = sp.batch.geometry, idx = bg.index, pos = bg.attributes.position, nor = bg.attributes.normal;
      const P = new Float32Array(sp.count * 9), N = new Float32Array(sp.count * 9);
      for (let t = 0; t < sp.count; t++) for (let k = 0; k < 3; k++) {
        const vi = idx.getX((sp.tri + t) * 3 + k), d = (t * 3 + k) * 3;
        P[d] = pos.getX(vi); P[d + 1] = pos.getY(vi); P[d + 2] = pos.getZ(vi);
        N[d] = nor.getX(vi); N[d + 1] = nor.getY(vi); N[d + 2] = nor.getZ(vi);
      }
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.BufferAttribute(P, 3));
      g.setAttribute('normal', new T.BufferAttribute(N, 3));
      g.computeBoundingBox(); g.computeBoundingSphere();
      const m = new T.Mesh(g, new T.MeshStandardMaterial({ color: 0x8d97a5, roughness: 0.6, metalness: 0.1, side: T.DoubleSide }));
      m.name = 'TMP_' + n;
      m.matrixAutoUpdate = false; m.matrix.copy(sp.batch.matrix);
      sp.batch.parent.add(m);
      window.__tmp.push(m);
    }
    window.__isoAll = [];
    v.scene.traverse(x => { if (x.isMesh) window.__isoAll.push([x, x.visible]); });
  });
  const iso = async (name) => pg.evaluate(({ name }) => {
    const v = window.__twin;
    for (const [x, vis] of window.__isoAll) x.visible = vis;
    for (const [x] of window.__isoAll) x.visible = false;
    const o = v.scene.getObjectByName(name || '');
    if (o) o.visible = true;
    v.scene.background = new window.__THREE.Color(0x0d1014);
  }, { name });
  const cam = async (pos, tgt, fov) => {
    await pg.evaluate(({ pos, tgt, fov }) => {
      const v = window.__twin;
      v._autoFrame = false; v.controls.enabled = false;
      v.camera.fov = fov; v.camera.updateProjectionMatrix();
      v.camera.position.set(pos[0], pos[1], pos[2]);
      v.controls.target.set(tgt[0], tgt[1], tgt[2]);
      v.camera.lookAt(v.controls.target); v.controls.update(); v.camera.updateMatrixWorld(true);
      const lb = document.querySelector('.lb-layer'); if (lb) lb.style.display = 'none';
      v.renderer.render(v.scene, v.camera);
    }, { pos, tgt, fov });
    await new Promise(r => setTimeout(r, 400));
  };
  for (const [n, tag] of [['TMP_工作台_工装49','j_49'],['TMP_工作台_工装20','j_20'],['TMP_工作台_工装66','j_66'],['TMP_工作台_工装14','j_14']]) {
    await iso(n);
    await cam([-2.18, 2.60, 1.20], [-2.18, 2.60, 0.02], 40);
    await pg.screenshot({ path: DIR + '/' + tag + '_front.png' });
    await cam([-2.90, 2.95, 0.85], [-2.18, 2.60, 0.02], 40);
    await pg.screenshot({ path: DIR + '/' + tag + '_iso.png' });
    console.log('done', n);
  }
  await b.close();
})();
