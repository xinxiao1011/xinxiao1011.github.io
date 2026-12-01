/* 第 162 轮 k：正对加热台特写（从 +z 方向看，即加热台正面）+ 孤立顶板/机身分别显示 */
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const DIR = 'tools/qa/_scratch/round162';
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'], protocolTimeout: 900000 });
  const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 860 });
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await new Promise(r => setTimeout(r, 1800));
  const snap = async (n) => { await new Promise(r => setTimeout(r, 400)); await pg.screenshot({ path: DIR + '/' + n + '.png' }); };
  const shoot = async (pos, tgt, fov, name) => {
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
    await snap(name);
  };
  const C = [-0.412, 1.79, -0.528];
  // 从 +z 正对加热台正面（加热台 z −0.67~−0.38，正面在 z≈−0.384）
  await shoot([-0.412, 1.80, 0.55], C, 30, 'k1_front_close');
  await shoot([-0.85, 2.05, 0.40], C, 30, 'k2_front_side');
  // 孤立：只留顶板+机身，隐掉其它
  await pg.evaluate(() => {
    const v = window.__twin;
    v.scene.traverse(x => {
      if (!x.isMesh) return;
      if (x.name === '加热台_顶板' || x.name === '加热台_机身') return;
      x.visible = false;
    });
    v.scene.background = new window.__THREE.Color(0x0b0d10);
  });
  await shoot([-0.412, 1.80, 0.55], C, 30, 'k3_iso_only');
  await shoot([-0.412, 1.80, 0.55], C, 28, 'k4_front_only');
  await b.close();
})();
