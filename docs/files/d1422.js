/* 第 155 轮 w：看两条带面的「收尾」（端部是否像被截断） */
const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'], protocolTimeout: 900000 });
  const pg = await b.newPage(); await pg.setViewport({ width: 1400, height: 800 });
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await new Promise(r => setTimeout(r, 1200));
  const shoot = async (pos, tgt, fov, name) => {
    await pg.evaluate(({ pos, tgt, fov }) => {
      const v = window.__twin, T = window.__THREE, rig = v.deviceRig;
      const W = a => { const p = new T.Vector3(a[0], a[1], a[2]); return rig ? rig.localToWorld(p) : p; };
      v._autoFrame = false; v.controls.enabled = false;
      v.camera.fov = fov; v.camera.updateProjectionMatrix();
      v.camera.position.copy(W(pos)); v.controls.target.copy(W(tgt));
      v.camera.lookAt(v.controls.target); v.controls.update(); v.camera.updateMatrixWorld(true);
      const lb = document.querySelector('.lb-layer'); if (lb) lb.style.display = 'none';
      v.renderer.render(v.scene, v.camera);
    }, { pos, tgt, fov });
    await new Promise(r => setTimeout(r, 400));
    await pg.screenshot({ path: 'tools/qa/_scratch/round155/' + name + '.png' });
  };
  // 台面04 两端（z −0.16 与 1.66）
  await shoot([0.914, 2.22, -0.62], [0.914, 2.02, 0.02], 30, 'w04_endA');
  await shoot([0.914, 2.22, 2.10], [0.914, 2.02, 1.56], 30, 'w04_endB');
  // 台面09 两端（x −1.31 与 0.52）
  await shoot([-1.62, 2.20, 2.18], [-1.28, 2.02, 2.18], 28, 'w09_endA');
  await shoot([0.82, 2.20, 2.18], [0.48, 2.02, 2.18], 28, 'w09_endB');
  await b.close();
})();
