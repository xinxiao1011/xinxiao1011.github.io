/* 第 156 轮 z：交付图（整机 / 盒台俯视 / 三格特写） */
const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'], protocolTimeout: 900000 });
  const pg = await b.newPage(); await pg.setViewport({ width: 1600, height: 900 });
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await new Promise(r => setTimeout(r, 1800));
  const snap = async (name) => { await new Promise(r => setTimeout(r, 550)); await pg.screenshot({ path: 'tools/qa/_scratch/round156/' + name + '.png' }); };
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
  await snap('z1_overview_labels');
  await pg.evaluate(() => { const lb = document.querySelector('.lb-layer'); if (lb) lb.style.display = 'none'; });
  await snap('z2_overview_clean');
  // 盒台俯视（贴近用户截图的角度）
  await shoot([0.11, 2.92, -1.06], [0.11, 2.14, -1.236], 26, 'z3_cassette_top', false);
  // 盒台 3/4 特写
  await shoot([0.62, 2.36, -1.72], [0.11, 2.12, -1.236], 38, 'z4_cassette_iso', false);
  await shoot([0.62, 2.36, -1.72], [0.11, 2.12, -1.236], 38, 'z5_cassette_iso_labels', true);
  // 三格逐个
  await shoot([0.30, 2.32, -1.60], [0.30, 2.14, -1.236], 26, 'z6_cell1_green', false);
  await shoot([-0.08, 2.32, -1.58], [-0.08, 2.14, -1.236], 24, 'z7_cell3_red', false);
  await b.close();
})();
