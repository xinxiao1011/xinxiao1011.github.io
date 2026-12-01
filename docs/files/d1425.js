/* 第 155 轮 z：交付图（整体 / 两条带面特写 / 俯视） */
const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'], protocolTimeout: 900000 });
  const pg = await b.newPage(); await pg.setViewport({ width: 1600, height: 900 });
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await new Promise(r => setTimeout(r, 1800));

  const snap = async (name) => { await new Promise(r => setTimeout(r, 500)); await pg.screenshot({ path: 'tools/qa/_scratch/round155/' + name + '.png' }); };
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

  // ① 默认视角（带标签）
  await pg.evaluate(() => { const v = window.__twin; v.resetView && v.resetView(); });
  await pg.evaluate(() => { const lb = document.querySelector('.lb-layer'); if (lb) lb.style.display = ''; });
  await snap('z1_overview_labels');
  // ② 默认视角（无标签）
  await pg.evaluate(() => { const lb = document.querySelector('.lb-layer'); if (lb) lb.style.display = 'none'; });
  await snap('z2_overview_clean');

  // ③ 传送带（04）带面特写，带标签
  await shoot([0.42, 2.38, 0.02], [0.914, 2.00, 0.80], 42, 'z3_belt1_labels', true);
  await shoot([0.914, 2.40, 0.18], [0.914, 2.00, 0.92], 40, 'z4_belt1_clean', false);
  // ⑤ 传送带二（09）
  await shoot([0.50, 2.36, 1.62], [-0.42, 2.00, 2.20], 42, 'z5_belt2_labels', true);
  await shoot([-1.30, 2.34, 1.72], [-0.42, 2.00, 2.20], 42, 'z6_belt2_clean', false);
  // ⑦ 俯视（用户截图的视角）
  await shoot([0.914, 2.86, 0.751], [0.914, 2.00, 0.752], 26, 'z7_belt1_top', false);
  await shoot([-0.399, 2.86, 2.177], [-0.399, 2.00, 2.178], 26, 'z8_belt2_top', false);
  await b.close();
})();
