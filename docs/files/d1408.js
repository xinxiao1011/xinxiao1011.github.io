/* 第 155 轮 h：临时黑带试验 —— 167 mm 窄带 vs 378 mm 全宽，看哪个像真带面 */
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
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await new Promise(r => setTimeout(r, 1200));

  // 建临时黑带
  await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, rig = v.deviceRig;
    const mat = new T.MeshStandardMaterial({ color: 0x14161a, roughness: 0.82, metalness: 0.02 });
    const add = (name, dev, w, d, y) => {
      const g = new T.BoxGeometry(w, 0.004, d);
      const m = new T.Mesh(g, mat);
      m.name = name;
      m.position.set(dev[0], y, dev[2]);
      m.userData.noBatch = true;
      (rig || v.scene).add(m);
      v.meshes.push(m);
      m.updateMatrixWorld(true);
      return m;
    };
    // 台面04：中心 x 0.9144，z 0.7506
    add('T_NARROW', [0.9144, 0, 0.7506], 0.167, 1.691, 2.0110);
    // 台面09：中心 x −0.3985，z 2.1772
    add('B_NARROW', [-0.3985, 0, 2.1772], 1.790, 0.116, 2.0118);
    window.__testBands = 1;
  });

  const shoot = async (az, el, node, fov, dist, name) => {
    await pg.evaluate(({ az, el, node, fov, dist }) => {
      const v = window.__twin, T = window.__THREE;
      const o = v.scene.getObjectByName(node);
      const bb = new T.Box3().setFromObject(o);
      const c = bb.getCenter(new T.Vector3());
      const dir = new T.Vector3(Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az));
      v._autoFrame = false; v.controls.enabled = false;
      v.camera.fov = fov; v.camera.updateProjectionMatrix();
      v.camera.position.copy(c).addScaledVector(dir, dist);
      v.controls.target.copy(c); v.camera.lookAt(c); v.controls.update();
      v.camera.updateMatrixWorld(true);
      const lb = document.querySelector('.lb-layer'); if (lb) lb.style.display = 'none';
      v.renderer.render(v.scene, v.camera);
    }, { az, el, node, fov, dist });
    await new Promise(r => setTimeout(r, 400));
    await pg.screenshot({ path: 'tools/qa/_scratch/round155/' + name + '.png' });
  };

  await shoot(-2.35, 0.55, '工作台_台面04', 34, 2.1, 't04_narrow_iso');
  await shoot(-Math.PI / 2, 1.45, '工作台_台面04', 34, 2.1, 't04_narrow_top');
  await shoot(2.55, 0.5, '工作台_台面09', 34, 2.2, 't09_narrow_iso');
  await shoot(-Math.PI / 2, 1.45, '工作台_台面09', 34, 2.2, 't09_narrow_top');

  // 换成全宽
  await pg.evaluate(() => {
    const v = window.__twin;
    v.scene.getObjectByName('T_NARROW').scale.x = 0.378 / 0.167;
    const b9 = v.scene.getObjectByName('B_NARROW');
    b9.scale.z = 0.205 / 0.116;
  });
  await shoot(-2.35, 0.55, '工作台_台面04', 34, 2.1, 't04_wide_iso');
  await shoot(-Math.PI / 2, 1.45, '工作台_台面04', 34, 2.1, 't04_wide_top');
  await shoot(2.55, 0.5, '工作台_台面09', 34, 2.2, 't09_wide_iso');
  await shoot(-Math.PI / 2, 1.45, '工作台_台面09', 34, 2.2, 't09_wide_top');

  await b.close();
})();
