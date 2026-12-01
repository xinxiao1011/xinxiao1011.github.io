/* 第 161 轮 c：一次只把一个候选件染洋红，从正面确认「宽扁挡板」到底属于谁 */
const puppeteer = require('puppeteer-core');
const DIR = 'tools/qa/_scratch/round160';
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'], protocolTimeout: 900000 });
  const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 760 });
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await new Promise(r => setTimeout(r, 1500));
  const info = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, R = n => +n.toFixed(3);
    window.__tmp = [];
    const out = {};
    for (const n of ['工作台_工装49', '工作台_工装20', '工作台_工装66', '工作台_工装14', '工作台_工装41']) {
      const o = v.scene.getObjectByName(n), sp = o && o.userData && o.userData.batchSpan;
      if (!sp) { out[n] = 'no span'; continue; }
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
      const m = new T.Mesh(g, new T.MeshStandardMaterial({ color: 0xff00aa, emissive: 0xff00aa, emissiveIntensity: 0.4, roughness: 0.5, side: T.DoubleSide }));
      m.name = 'TMP_' + n;
      m.matrixAutoUpdate = false; m.matrix.copy(sp.batch.matrix);
      sp.batch.parent.add(m);
      m.visible = false;
      window.__tmp.push(m);
      m.updateMatrixWorld(true);
      const B = new T.Box3().setFromObject(m);
      out[n] = { tri: sp.count, bb: [R(B.min.x), R(B.max.x), R(B.min.y), R(B.max.y), R(B.min.z), R(B.max.z)] };
    }
    return out;
  });
  console.log(JSON.stringify(info, null, 1));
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
  for (const n of ['工作台_工装49', '工作台_工装20', '工作台_工装66', '工作台_工装14', '工作台_工装41']) {
    await pg.evaluate(({ n }) => {
      for (const m of window.__tmp) m.visible = m.name === 'TMP_' + n;
    }, { n });
    await cam([-2.18, 2.72, 1.15], [-2.18, 2.55, 0.02], 42);
    const tag = n.replace('工作台_工装', 'k_');
    await pg.screenshot({ path: DIR + '/' + tag + '_magenta.png' });
    console.log('shot', tag);
  }
  await b.close();
})();
