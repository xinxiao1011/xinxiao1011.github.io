/* 第 162 轮 z3：最终交付图 —— 加热台孤立清晰展示（深色背景，完整呈现配色） */
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const DIR = 'tools/qa/_scratch/round162';
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'], protocolTimeout: 900000 });
  const pg = await b.newPage(); await pg.setViewport({ width: 1600, height: 900 });
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await new Promise(r => setTimeout(r, 1800));
  const snap = async (n) => { await new Promise(r => setTimeout(r, 500)); await pg.screenshot({ path: DIR + '/' + n + '.png' }); console.log('shot', n); };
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
  // 孤立：只留加热台顶板+机身
  await pg.evaluate(() => {
    const v = window.__twin;
    v.scene.traverse(x => {
      if (!x.isMesh) return;
      if (x.name === '加热台_顶板' || x.name === '加热台_机身') return;
      x.visible = false;
    });
    v.scene.background = new window.__THREE.Color(0x23272b);  // 深灰蓝背景
  });
  const C = [-0.412, 1.79, -0.528];
  await shoot([-0.85, 2.10, 0.55], C, 24, 'F1_加热台_斜视');
  await shoot([-0.412, 1.90, 0.75], C, 22, 'F2_加热台_正面');
  await shoot([-0.412, 2.75, -0.30], C, 24, 'F3_加热台_俯视');
  await shoot([-0.15, 1.60, 0.45], C, 24, 'F4_加热台_仰视');
  await b.close();
})();
