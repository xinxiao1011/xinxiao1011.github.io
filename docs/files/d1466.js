/* 第 159 轮 e：低角度 / 贴近用户截图机位 —— 确认盒底与侧面没有灰色残留 */
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const DIR = 'tools/qa/_scratch/round159';
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'], protocolTimeout: 900000 });
  const pg = await b.newPage(); await pg.setViewport({ width: 1400, height: 880 });
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await new Promise(r => setTimeout(r, 1600));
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
    await new Promise(r => setTimeout(r, 450));
    await pg.screenshot({ path: DIR + '/' + name + '.png' });
  };
  await shoot([0.88, 2.30, 0.62], [1.235, 2.10, 0.02], 30, 'e1_user_angle');   // 贴近用户截图
  await shoot([1.05, 2.16, 0.70], [1.235, 2.10, 0.02], 30, 'e2_low');
  await shoot([1.40, 2.24, -0.42], [1.235, 2.10, 0.02], 30, 'e3_low_back');
  await b.close();
})();
