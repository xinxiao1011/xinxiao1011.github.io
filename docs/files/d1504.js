/* 第 162 轮 z：交付图（整机 / 加热台特写 / 斜视 / 俯视 / 带标签 / 孤立对照） */
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const DIR = 'tools/qa/_scratch/round162';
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
  // 整机
  await pg.evaluate(() => { const v = window.__twin; v.resetView && v.resetView(); const lb = document.querySelector('.lb-layer'); if (lb) lb.style.display = ''; });
  await snap('01_整机_带标签');
  await pg.evaluate(() => { const lb = document.querySelector('.lb-layer'); if (lb) lb.style.display = 'none'; });
  await snap('02_整机_无标签');

  // 加热台中心 (0.412, 1.79, -0.528)；从正面（+z 侧）与侧面取景
  const C = [-0.412, 1.79, -0.528];
  await shoot([-0.412, 1.80, 0.60], C, 30, '03_加热台_正面特写', false);
  await shoot([-0.90, 2.10, 0.45], C, 32, '04_加热台_斜视', false);
  await shoot([-0.412, 2.60, -0.30], C, 34, '05_加热台_俯视', false);
  await shoot([-0.412, 1.80, 0.60], C, 30, '06_加热台_带标签', true);
  await shoot([-0.10, 1.55, 0.55], C, 32, '07_加热台_仰视', false);
  console.log('PAGEERR ' + JSON.stringify(errs));
  await b.close();
})();
