/* 第 158 轮 z：交付图（整机 / 校准斜台特写 / 三件白件同框） */
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const DIR = 'tools/qa/_scratch/round158';
if (!fs.existsSync(DIR)) fs.mkdirSync(DIR, { recursive: true });
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'], protocolTimeout: 900000 });
  const pg = await b.newPage(); await pg.setViewport({ width: 1600, height: 900 });
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await new Promise(r => setTimeout(r, 1800));
  const snap = async (n) => { await new Promise(r => setTimeout(r, 550)); await pg.screenshot({ path: DIR + '/' + n + '.png' }); };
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
  await snap('01_整机_带标签');
  await pg.evaluate(() => { const lb = document.querySelector('.lb-layer'); if (lb) lb.style.display = 'none'; });
  await snap('02_整机_无标签');
  const C = [-0.709, 2.03, 0.444];
  await shoot([-0.76, 2.47, -0.19], C, 40, '03_校准斜台_特写', false);
  await shoot([-0.90, 2.52, -0.30], C, 46, '04_校准斜台_特写_带标签', true);
  await shoot([-0.72, 2.95, 0.60], C, 36, '05_校准斜台_俯视', false);
  await shoot([-1.30, 2.75, -0.55], C, 44, '06_校准斜台_环境', false);
  await shoot([0.55, 3.30, 2.10], [0.62, 2.05, 0.10], 46, '07_三件白件同框', false);
  await b.close();
})();
