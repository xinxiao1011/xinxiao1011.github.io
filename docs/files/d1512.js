/* 第 163 轮 f：俯视 + 斜视芯片台，确认空格布局 */
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const DIR = 'tools/qa/_scratch/round163';
if (!fs.existsSync(DIR)) fs.mkdirSync(DIR, { recursive: true });
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'], protocolTimeout: 900000 });
  const pg = await b.newPage(); await pg.setViewport({ width: 1600, height: 900 });
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await new Promise(r => setTimeout(r, 1800));
  const snap = async (n) => { await new Promise(r => setTimeout(r, 400)); await pg.screenshot({ path: DIR + '/' + n + '.png' }); console.log('shot', n); };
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
  // 芯片台上层台中心：世界 (2.02, 2.38, 0.11) 附近
  const C = [2.02, 2.38, 0.11];
  await shoot([2.02, 2.95, 0.11], C, 20, 'A_俯视');
  await shoot([1.55, 2.55, 0.55], C, 26, 'B_斜视_前');
  await shoot([2.6, 2.55, -0.4], C, 26, 'C_斜视_后');
  await shoot([2.02, 2.42, 0.95], C, 22, 'D_正对z');
  await b.close();
})();
