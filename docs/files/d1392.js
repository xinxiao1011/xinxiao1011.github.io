/* 第 154 轮 · 滑桥交付拍摄（机位由 probe154c 射线检测给出） */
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
  await new Promise(r => setTimeout(r, 1600));

  // 默认页
  await pg.screenshot({ path: 'tools/qa/_scratch/round154/d0_default.png' });

  const shoot = async (pos, tgt, fov, name, hideLabels) => {
    await pg.evaluate(({ pos, tgt, fov, hideLabels }) => {
      const v = window.__twin;
      v._autoFrame = false; v.controls.enabled = false;
      v.camera.fov = fov; v.camera.updateProjectionMatrix();
      v.camera.position.set(pos[0], pos[1], pos[2]);
      v.controls.target.set(tgt[0], tgt[1], tgt[2]);
      v.camera.lookAt(v.controls.target); v.controls.update();
      v.camera.updateMatrixWorld(true);
      const lb = document.querySelector('.lb-layer');
      if (lb) lb.style.display = hideLabels ? 'none' : '';
      v.renderer.render(v.scene, v.camera);
    }, { pos, tgt, fov, hideLabels: !!hideLabels });
    await new Promise(r => setTimeout(r, 420));
    await pg.screenshot({ path: 'tools/qa/_scratch/round154/' + name + '.png' });
  };

  // 滑桥中心（两片中点）
  const C = [1.27, 1.90, 0.667];

  await shoot([0.286, 2.705, 0.273], C, 34, 'd1_high');
  await shoot([0.286, 2.705, 0.273], C, 34, 'd1_high_nl', true);
  await shoot([0.452, 2.564, -0.151], C, 32, 'd2_mid_nl', true);
  await shoot([0.028, 2.055, 0.17], [1.27, 1.87, 0.667], 34, 'd3_low_nl', true);
  await shoot([0.72, 2.32, 0.28], [1.27, 1.95, 0.667], 40, 'd4_close_nl', true);
  await shoot([-0.35, 2.90, -0.75], [1.20, 1.90, 0.60], 38, 'd5_wide_nl', true);
  // 与成品桥同框（比较白色一致性）
  await shoot([0.85, 2.45, -1.30], [-0.55, 1.88, 0.10], 46, 'd6_pair_nl', true);

  await b.close();
})();
