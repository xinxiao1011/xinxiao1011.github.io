/* 第 154 轮 · 从台面前沿看两片并排（验证两片都白了） */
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
  await new Promise(r => setTimeout(r, 1700));

  const shoot = async (pos, tgt, fov, name, labels) => {
    await pg.evaluate(({ pos, tgt, fov, labels }) => {
      const v = window.__twin;
      v._autoFrame = false; v.controls.enabled = false;
      v.camera.fov = fov; v.camera.updateProjectionMatrix();
      v.camera.position.set(pos[0], pos[1], pos[2]);
      v.controls.target.set(tgt[0], tgt[1], tgt[2]);
      v.camera.lookAt(v.controls.target); v.controls.update();
      v.camera.updateMatrixWorld(true);
      const lb = document.querySelector('.lb-layer');
      if (lb) lb.style.display = labels ? '' : 'none';
      v.renderer.render(v.scene, v.camera);
    }, { pos, tgt, fov, labels: !!labels });
    await new Promise(r => setTimeout(r, 450));
    await pg.screenshot({ path: 'tools/qa/_scratch/round154/' + name + '.png' });
  };

  // 沿 −z 看：两片在 x 上分开，能同时看到两片轮廓
  await shoot([1.27, 2.20, -0.42], [1.27, 1.86, 0.667], 38, 'h1_pair_front', true);
  await shoot([1.10, 2.34, -0.55], [1.30, 1.84, 0.667], 42, 'h2_pair_wide', false);
  // 俯视两片
  await shoot([1.27, 2.72, 0.05], [1.27, 1.84, 0.667], 40, 'h3_pair_top', false);
  await b.close();
})();
