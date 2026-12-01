/* 第 163 轮 r：正确孤立芯片台，清晰截图验证 */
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
    // 只对 mesh 隐藏非芯片台/芯片的件；保留 Group 和 Scene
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
  const C = [2.09, 2.38, 0.11];
  await shoot([2.09, 2.55, 0.11], C, 18, 'Y1_俯视');
  await shoot([2.09, 2.55, -0.25], C, 20, 'Y2_俯前');
  await shoot([1.85, 2.45, 0.55], C, 26, 'Y3_斜前');
  await shoot([2.35, 2.45, -0.35], C, 26, 'Y4_斜后');
  await shoot([2.09, 2.40, 0.70], C, 26, 'Y5_正面');
  await b.close();
})();
