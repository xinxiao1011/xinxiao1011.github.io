/* 第 155 轮 p：检查黑胶带是否装上，并出图 */
const puppeteer = require('puppeteer-core');

(async () => {
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new',
    args: ['--no-sandbox', '--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'],
    protocolTimeout: 900000,
  });
  const pg = await b.newPage();
  await pg.setViewport({ width: 1600, height: 900 });
  const errs = [];
  pg.on('pageerror', e => errs.push(e.message));
  pg.on('console', m => { const t = m.text(); if (/Twin/.test(t)) console.log('[page]', t); });
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await new Promise(r => setTimeout(r, 1500));

  const info = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE;
    const out = [];
    v.scene.traverse(o => {
      if (!o.userData.beltBand) return;
      const bb = new T.Box3().setFromObject(o);
      const s = bb.getSize(new T.Vector3()), c = bb.getCenter(new T.Vector3());
      out.push({ name: o.name, size: [+s.x.toFixed(3), +s.y.toFixed(3), +s.z.toFixed(3)],
        minY: +bb.min.y.toFixed(4), maxY: +bb.max.y.toFixed(4), c: [+c.x.toFixed(3), +c.y.toFixed(3), +c.z.toFixed(3)],
        callsBefore: 0 });
    });
    return { bands: out, calls: v.renderer.info.render.calls, tris: v.renderer.info.render.triangles, errs: 0 };
  });
  console.log(JSON.stringify(info, null, 1), 'pageerrors:', errs);

  const shoot = async (pos, tgt, fov, name) => {
    await pg.evaluate(({ pos, tgt, fov }) => {
      const v = window.__twin, T = window.__THREE, rig = v.deviceRig;
      const W = a => { const p = new T.Vector3(a[0], a[1], a[2]); return rig ? rig.localToWorld(p) : p; };
      const P = W(pos), Q = W(tgt);
      v._autoFrame = false; v.controls.enabled = false;
      v.camera.fov = fov; v.camera.updateProjectionMatrix();
      v.camera.position.copy(P); v.controls.target.copy(Q);
      v.camera.lookAt(Q); v.controls.update(); v.camera.updateMatrixWorld(true);
      const lb = document.querySelector('.lb-layer'); if (lb) lb.style.display = 'none';
      v.renderer.render(v.scene, v.camera);
    }, { pos, tgt, fov });
    await new Promise(r => setTimeout(r, 420));
    await pg.screenshot({ path: 'tools/qa/_scratch/round155/' + name + '.png' });
  };

  // 台面04 设备坐标：中心 (0.914, 1.83, 0.75)
  await shoot([0.914, 2.60, -0.55], [0.914, 1.95, 0.80], 40, 'p04_a');
  await shoot([1.72, 2.45, 0.20], [0.914, 1.95, 0.80], 40, 'p04_b');
  await shoot([0.914, 2.62, 0.75], [0.914, 1.98, 0.75], 34, 'p04_top');
  // 台面09 设备坐标：中心 (−0.40, 1.84, 2.18)
  await shoot([-1.55, 2.55, 1.62], [-0.40, 1.95, 2.18], 40, 'p09_a');
  await shoot([0.75, 2.45, 1.70], [-0.40, 1.95, 2.18], 40, 'p09_b');
  await shoot([-0.40, 2.60, 2.18], [-0.40, 1.98, 2.18], 34, 'p09_top');

  await b.close();
})();
