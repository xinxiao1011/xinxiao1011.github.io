/* 第 156 轮 i：整机视角 + 盒台特写（带标签）+ 点选校验 */
const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'], protocolTimeout: 900000 });
  const pg = await b.newPage(); await pg.setViewport({ width: 1600, height: 900 });
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await new Promise(r => setTimeout(r, 1800));
  const snap = async (name) => { await new Promise(r => setTimeout(r, 500)); await pg.screenshot({ path: 'tools/qa/_scratch/round156/' + name + '.png' }); };
  const shoot = async (pos, tgt, fov, name, labels) => {
    await pg.evaluate(({ pos, tgt, fov, labels }) => {
      const v = window.__twin, T = window.__THREE, rig = v.deviceRig;
      const W = a => { const p = new T.Vector3(a[0], a[1], a[2]); return rig ? rig.localToWorld(p) : p; };
      v._autoFrame = false; v.controls.enabled = false;
      v.camera.fov = fov; v.camera.updateProjectionMatrix();
      v.camera.position.copy(W(pos)); v.controls.target.copy(W(tgt));
      v.camera.lookAt(v.controls.target); v.controls.update(); v.camera.updateMatrixWorld(true);
      const lb = document.querySelector('.lb-layer'); if (lb) lb.style.display = labels ? '' : 'none';
      v.renderer.render(v.scene, v.camera);
    }, { pos, tgt, fov, labels: !!labels });
    await snap(name);
  };
  await pg.evaluate(() => { const v = window.__twin; v.resetView && v.resetView(); });
  await pg.evaluate(() => { const lb = document.querySelector('.lb-layer'); if (lb) lb.style.display = ''; });
  await snap('i1_default_labels');
  await pg.evaluate(() => { const lb = document.querySelector('.lb-layer'); if (lb) lb.style.display = 'none'; });
  await snap('i2_default_clean');
  await shoot([0.55, 2.30, -1.80], [0.11, 2.10, -1.236], 42, 'i3_cassette_close', true);
  await shoot([0.11, 2.30, -0.62], [0.11, 2.18, -1.236], 26, 'i4_cell2_lid', false);
  await shoot([-0.25, 2.30, -0.62], [-0.08, 2.18, -1.236], 24, 'i5_cell3_lid', false);

  // 点选校验：底板 / 第一格盒子 / 第二格盒盖
  const click = async (local) => {
    const pt = await pg.evaluate((local) => {
      const v = window.__twin, T = window.__THREE, rig = v.deviceRig;
      const p = new T.Vector3(local[0], local[1], local[2]);
      if (rig) rig.localToWorld(p);
      p.project(v.camera);
      return { x: (p.x + 1) / 2 * window.innerWidth, y: (1 - p.y) / 2 * window.innerHeight };
    }, local);
    await pg.mouse.click(pt.x, pt.y);
    await new Promise(r => setTimeout(r, 300));
    return pg.evaluate(() => {
      const s = window.__twin.selected;
      return s ? { name: s.name, mat: s.material && s.material.name } : null;
    });
  };
  await shoot([0.55, 2.30, -1.80], [0.11, 2.10, -1.236], 42, 'i6_pick_view', false);
  console.log('pick 底板:', JSON.stringify(await click([0.02, 2.1728, -1.50])));
  console.log('pick 第二格盒体:', JSON.stringify(await click([0.1107, 2.11, -1.00])));
  console.log('pick 第一格盒盖:', JSON.stringify(await click([0.3004, 2.1823, -1.00])));
  await b.close();
})();
