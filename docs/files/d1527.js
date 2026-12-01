/* 第 163 轮 t：放大空行区域，高倍率截图验证新芯片 */
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const DIR = 'tools/qa/_scratch/round163';
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'], protocolTimeout: 900000 });
  const pg = await b.newPage(); await pg.setViewport({ width: 1600, height: 900 });
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await new Promise(r => setTimeout(r, 1800));
  await pg.evaluate(() => {
    const v = window.__twin;
    v.scene.traverse(x => {
      if (!x.isMesh) return;
      const keep = /工装02$/.test(x.name) || /工装75$/.test(x.name) || /工装76$/.test(x.name) || /工装77$/.test(x.name) || /空行芯片/.test(x.name);
      if (!keep) x.visible = false;
    });
    v.scene.background = new window.__THREE.Color(0x2a2e33);
  });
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
  // 空行世界 x=2.153，芯片行 x=2.023。聚焦两行
  const C = [2.09, 2.38, 0.11];
  await shoot([2.09, 2.70, 0.11], C, 10, 'Z1_超高俯视');
  await shoot([2.09, 2.48, 0.11], C, 12, 'Z2_俯视');
  // 聚焦空行单颗芯片
  const C2 = [2.153, 2.38, -0.078];
  await shoot([2.153, 2.46, -0.078], C2, 6, 'Z3_空行芯片特写俯视');
  await shoot([2.05, 2.44, 0.05], C2, 8, 'Z4_空行芯片特写斜视');
  await b.close();
})();
