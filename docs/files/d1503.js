/* 第 162 轮 m：孤立渲染加热台顶板+机身，重点看顶板拉丝金属质感 */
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
  // 孤立：只留顶板+机身，浅色背景
  await pg.evaluate(() => {
    const v = window.__twin;
    v.scene.traverse(x => {
      if (!x.isMesh) return;
      if (x.name === '加热台_顶板' || x.name === '加热台_机身') return;
      x.visible = false;
    });
    v.scene.background = new window.__THREE.Color(0x9aa0a6);  // 中灰背景，让金属反射有内容可映
  });
  const C = [-0.412, 1.79, -0.528];
  await shoot([-0.85, 2.15, 0.55], C, 26, 'm1_iso_bright');
  await shoot([-0.412, 1.95, 0.70], C, 24, 'm2_front_bright');
  await shoot([-0.412, 2.70, -0.35], C, 24, 'm3_top_bright');
  await b.close();
})();
