/* 第 154 轮 · 整体图：找一个能同时看到整机与滑桥的机位 */
const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new',
    args: ['--no-sandbox', '--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'],
    protocolTimeout: 900000,
  });
  const pg = await b.newPage();
  await pg.setViewport({ width: 1600, height: 900 });
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await new Promise(r => setTimeout(r, 1700));

  const shoot = async (pos, tgt, fov, name) => {
    await pg.evaluate(({ pos, tgt, fov }) => {
      const v = window.__twin;
      v._autoFrame = false; v.controls.enabled = false;
      v.camera.fov = fov; v.camera.updateProjectionMatrix();
      v.camera.position.set(pos[0], pos[1], pos[2]);
      v.controls.target.set(tgt[0], tgt[1], tgt[2]);
      v.camera.lookAt(v.controls.target); v.controls.update();
      v.camera.updateMatrixWorld(true);
      v.renderer.render(v.scene, v.camera);
    }, { pos, tgt, fov });
    await new Promise(r => setTimeout(r, 450));
    await pg.screenshot({ path: 'tools/qa/_scratch/round154/' + name + '.png' });
  };

  // 右前上方俯视整机（滑桥在近侧）
  await shoot([2.05, 4.35, 2.75], [0.15, 1.55, 0.05], 42, 'g1_hi_right');
  // 台内侧稍高，整机带滑桥
  await shoot([-1.35, 3.55, -1.05], [0.85, 1.70, 0.30], 44, 'g2_hi_in');
  // 俯视整台
  await shoot([0.55, 5.05, 1.55], [0.25, 1.45, 0.10], 44, 'g3_top');
  await b.close();
})();
