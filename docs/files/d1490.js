/* 第 161 轮 z：交付图（整机 / 蓝挡板特写 / 两台黑相机 / 同框） */
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const DIR = 'tools/qa/_scratch/round161';
if (!fs.existsSync(DIR)) fs.mkdirSync(DIR, { recursive: true });
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'], protocolTimeout: 900000 });
  const pg = await b.newPage(); await pg.setViewport({ width: 1600, height: 900 });
  const errs = []; pg.on('pageerror', e => errs.push(String(e)));
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await new Promise(r => setTimeout(r, 1800));
  const snap = async (n) => { await new Promise(r => setTimeout(r, 550)); await pg.screenshot({ path: DIR + '/' + n + '.png' }); console.log('shot', n); };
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
  // 整机：带标签 / 无标签
  await pg.evaluate(() => { const v = window.__twin; v.resetView && v.resetView(); const lb = document.querySelector('.lb-layer'); if (lb) lb.style.display = ''; });
  await snap('01_整机_带标签');
  await pg.evaluate(() => { const lb = document.querySelector('.lb-layer'); if (lb) lb.style.display = 'none'; });
  await snap('02_整机_无标签');

  // 蓝挡板正面 / 斜视 / 带标签 / 仰视
  await shoot([-2.18, 2.72, 1.15], [-2.18, 2.55, 0.02], 42, '03_蓝挡板_正面特写', false);
  await shoot([-2.70, 2.80, 0.90], [-2.18, 2.55, 0.02], 40, '04_蓝挡板_斜视', false);
  await shoot([-2.18, 2.25, 0.85], [-2.18, 2.55, 0.02], 38, '05_蓝挡板_仰视', false);
  await shoot([-2.18, 2.72, 1.15], [-2.18, 2.55, 0.02], 42, '06_蓝挡板_带标签', true);

  // 黑相机 1 / 黑相机 2 + 蓝挡板同框
  await shoot([-2.05, 2.95, 2.05], [-0.75, 2.45, 0.95], 40, '07_摄像头1_黑_特写', false);
  await shoot([-2.52, 2.42, 0.60], [-2.18, 2.47, 0.01], 26, '08_摄像头2_黑_特写', false);
  await shoot([-2.18, 2.72, 1.15], [-2.18, 2.55, 0.02], 42, '09_相机2与蓝挡板_同框', false);
  console.log('PAGEERR ' + JSON.stringify(errs));
  await b.close();
})();
