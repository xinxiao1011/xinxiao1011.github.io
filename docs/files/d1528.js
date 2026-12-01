/* 第 163 轮 u：隐藏所有 UI，干净渲染芯片台 + 芯片 */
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
    // 隐藏所有 UI 覆盖层
    document.querySelectorAll('.hud,.panel,.dock,.footer,.docbar,.docdrawer,.lb-layer,.overlay,.brand,.kpi-grid,.joint-grid,.data-card,.clock,.card-info').forEach(el => el.style.display = 'none');
    // 只保留芯片台 + 芯片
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
      v.renderer.render(v.scene, v.camera);
    }, { pos, tgt, fov });
    await snap(name);
  };
  const C = [2.09, 2.38, 0.11];
  await shoot([2.09, 2.55, 0.11], C, 16, 'F1_俯视全');
  await shoot([2.09, 2.48, -0.2], C, 18, 'F2_俯前');
  await shoot([1.88, 2.44, 0.5], C, 22, 'F3_斜前');
  await shoot([2.32, 2.44, -0.3], C, 22, 'F4_斜后');
  await b.close();
})();
