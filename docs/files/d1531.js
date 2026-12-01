/* 第 163 轮 x：临时把新芯片基板改亮红，确认渲染位置 */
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
    document.querySelectorAll('.hud,.panel,.dock,.footer,.docbar,.docdrawer,.lb-layer,.overlay,.brand,.kpi-grid,.joint-grid,.data-card,.clock,.card-info,.log').forEach(el => el.style.display = 'none');
    v.scene.traverse(x => {
      if (!x.isMesh) return;
      const keep = /工装02$/.test(x.name) || /工装75$/.test(x.name) || /工装76$/.test(x.name) || /工装77$/.test(x.name) || /空行芯片/.test(x.name);
      if (!keep) x.visible = false;
    });
    // 新芯片基板改亮红，顶盖改亮黄，方便定位
    v.root.traverse(x => {
      if (x.name && x.name.includes('_基板')) { x.material = x.material.clone(); x.material.color.set(0xff0000); }
      if (x.name && x.name.includes('_顶盖')) { x.material = x.material.clone(); x.material.color.set(0xffff00); }
    });
    v.scene.background = new window.__THREE.Color(0x2f343a);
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
  await shoot([2.09, 2.58, 0.11], C, 22, 'H1_俯视_红黄测试');
  await shoot([1.95, 2.50, 0.55], C, 26, 'H2_斜前_红黄测试');
  await b.close();
})();
