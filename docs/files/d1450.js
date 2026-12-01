/* 第 157 轮 z：交付图（整机 / 三块台板俯视 / 斜视 / 特写） */
const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'], protocolTimeout: 900000 });
  const pg = await b.newPage(); await pg.setViewport({ width: 1600, height: 900 });
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await new Promise(r => setTimeout(r, 1800));
  const snap = async (n) => { await new Promise(r => setTimeout(r, 550)); await pg.screenshot({ path: 'tools/qa/_scratch/round157/' + n + '.png' }); };
  const shoot = async (pos, tgt, fov, name, labels) => {
    await pg.evaluate(({ pos, tgt, fov, labels }) => {
      const v = window.__twin;
      v._autoFrame = false; v.controls.enabled = false;
      v.camera.fov = fov; v.camera.updateProjectionMatrix();
      v.camera.position.set(pos[0], pos[1], pos[2]);
      v.controls.target.set(tgt[0], tgt[1], tgt[2]);
      v.camera.lookAt(v.controls.target); v.controls.update(); v.camera.updateMatrixWorld(true);
      const lb = document.querySelector('.lb-layer'); if (lb) lb.style.display = labels ? '' : 'none';
      v.renderer.render(v.scene, v.camera);
    }, { pos, tgt, fov, labels: !!labels });
    await snap(name);
  };
  await pg.evaluate(() => { const v = window.__twin; v.resetView && v.resetView(); const lb = document.querySelector('.lb-layer'); if (lb) lb.style.display = ''; });
  await snap('z1_overview_labels');
  await pg.evaluate(() => { const lb = document.querySelector('.lb-layer'); if (lb) lb.style.display = 'none'; });
  await snap('z2_overview_clean');
  // 贴近用户截图的角度：从左前上方俯看三块台板
  await shoot([1.25, 3.05, 1.30], [1.55, 2.08, 0.06], 33, 'z3_three_tables_iso', false);
  await shoot([1.55, 3.45, 0.55], [1.55, 2.10, 0.06], 30, 'z4_three_tables_top', false);
  await shoot([1.30, 3.05, 1.30], [1.55, 2.08, 0.06], 33, 'z5_three_tables_labels', true);
  await shoot([1.85, 2.52, 1.05], [1.72, 2.10, 0.10], 32, 'z6_plate02_close', false);
  await shoot([0.98, 2.50, 0.95], [1.20, 2.10, 0.10], 32, 'z7_plate03_close', false);
  await b.close();
})();
