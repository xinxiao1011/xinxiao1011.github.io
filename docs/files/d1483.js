/* 第 160 轮 i：用 batchSpan 把 工装14 / 49 / 20 临时切出来染色，确认摄像头2 上面那圈是谁 */
const puppeteer = require('puppeteer-core');
const DIR = 'tools/qa/_scratch/round160';
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'], protocolTimeout: 900000 });
  const pg = await b.newPage(); await pg.setViewport({ width: 1100, height: 860 });
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await new Promise(r => setTimeout(r, 1500));
  const info = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE;
    const SPEC = { '工作台_工装14': 0xff2040, '工作台_工装49': 0x20ff60, '工作台_工装20': 0x2060ff, '工作台_工装66': 0xffc020 };
    const out = {};
    for (const [n, hex] of Object.entries(SPEC)) {
      const o = v.scene.getObjectByName(n);
      const sp = o && o.userData && o.userData.batchSpan;
      if (!sp) { out[n] = 'no span'; continue; }
      const bg = sp.batch.geometry, idx = bg.index, pos = bg.attributes.position, nor = bg.attributes.normal;
      const P = new Float32Array(sp.count * 9), N = new Float32Array(sp.count * 9);
      for (let t = 0; t < sp.count; t++) {
        for (let k = 0; k < 3; k++) {
          const vi = idx.getX((sp.tri + t) * 3 + k), d = (t * 3 + k) * 3;
          P[d] = pos.getX(vi); P[d + 1] = pos.getY(vi); P[d + 2] = pos.getZ(vi);
          N[d] = nor.getX(vi); N[d + 1] = nor.getY(vi); N[d + 2] = nor.getZ(vi);
        }
      }
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.BufferAttribute(P, 3));
      g.setAttribute('normal', new T.BufferAttribute(N, 3));
      g.computeBoundingBox(); g.computeBoundingSphere();
      const m = new T.Mesh(g, new T.MeshStandardMaterial({ color: hex, emissive: hex, emissiveIntensity: 0.35, roughness: 0.5 }));
      m.name = 'TMP_' + n;
      m.matrixAutoUpdate = false; m.matrix.copy(sp.batch.matrix);
      sp.batch.parent.add(m);
      const bb = new T.Box3().setFromObject(m), R = x => +x.toFixed(3);
      out[n] = { tri: sp.count, bb: [R(bb.min.x), R(bb.max.x), R(bb.min.y), R(bb.max.y), R(bb.min.z), R(bb.max.z)] };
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
  await cam([-2.62, 2.40, 0.72], [-2.18, 2.50, 0.01], 24); await pg.screenshot({ path: DIR + '/i1_colors.png' });
  await cam([-2.18, 2.34, 0.98], [-2.18, 2.50, 0.01], 24); await pg.screenshot({ path: DIR + '/i2_colors_front.png' });
  await b.close();
})();
