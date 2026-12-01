/* 第 162 轮 z2：补拍加热台清晰特写（从斜上后方，避开立柱遮挡） */
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const DIR = 'tools/qa/_scratch/round162';
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'], protocolTimeout: 900000 });
  const pg = await b.newPage(); await pg.setViewport({ width: 1600, height: 900 });
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await new Promise(r => setTimeout(r, 1800));
  const snap = async (n) => { await new Promise(r => setTimeout(r, 500)); await pg.screenshot({ path: DIR + '/' + n + '.png' }); console.log('shot', n); };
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
  const C = [-0.412, 1.79, -0.528];
  // 从斜后上方（-x,-z 侧）看，避开正面 +z 的立柱
  await shoot([-0.90, 2.35, 0.10], C, 26, '08_加热台_斜后特写', false);
  await shoot([-0.90, 2.35, 0.10], C, 26, '09_加热台_斜后带标签', true);
  await b.close();
})();
