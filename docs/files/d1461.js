/* 第 158 轮 z3：从斜台一侧看向盒子台/物件台（三件白件同框，视距更近） */
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const DIR = 'tools/qa/_scratch/round158';
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'], protocolTimeout: 900000 });
  const pg = await b.newPage(); await pg.setViewport({ width: 1600, height: 900 });
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await new Promise(r => setTimeout(r, 1800));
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
    await new Promise(r => setTimeout(r, 500));
    await pg.screenshot({ path: DIR + '/' + name + '.png' });
  };
  await shoot([-1.50, 2.55, 1.10], [0.85, 2.06, 0.10], 50, 'g1');
  await shoot([-1.60, 2.90, 0.20], [0.90, 2.06, 0.20], 50, 'g2');
  await b.close();
})();
