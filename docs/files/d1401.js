/* 第 155 轮 c：拍摄两条传送带（设备坐标 → rig 世界坐标） */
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
  await new Promise(r => setTimeout(r, 1500));

  const shoot = async (pos, tgt, fov, name, labels) => {
    await pg.evaluate(({ pos, tgt, fov, labels }) => {
      const v = window.__twin, T = window.__THREE, rig = v.deviceRig;
      const W = a => { const p = new T.Vector3(a[0], a[1], a[2]); return rig ? rig.localToWorld(p) : p; };
      const P = W(pos), Q = W(tgt);
      v._autoFrame = false; v.controls.enabled = false;
      v.camera.fov = fov; v.camera.updateProjectionMatrix();
      v.camera.position.copy(P);
      v.controls.target.copy(Q);
      v.camera.lookAt(Q); v.controls.update();
      v.camera.updateMatrixWorld(true);
      const lb = document.querySelector('.lb-layer');
      if (lb) lb.style.display = labels ? '' : 'none';
      v.renderer.render(v.scene, v.camera);
    }, { pos, tgt, fov, labels: !!labels });
    await new Promise(r => setTimeout(r, 400));
    await pg.screenshot({ path: 'tools/qa/_scratch/round155/' + name + '.png' });
  };

  // 台面04（传送带一）：dev 中心 (0.9144, 1.829, 0.751)，0.587 × 0.36 × 1.823
  await shoot([0.9144, 3.10, 0.75], [0.9144, 1.95, 0.75], 22, 'a04_top', false);
  await shoot([0.16, 2.55, -0.35], [0.9144, 1.90, 0.78], 34, 'a04_iso', false);
  await shoot([1.60, 2.30, 1.90], [0.9144, 1.92, 0.90], 34, 'a04_iso2', false);
  await shoot([0.9144, 2.25, -0.55], [0.9144, 1.98, 0.80], 30, 'a04_front', false);

  // 台面09（传送带二）：dev 中心 (−0.3985, 1.843, 2.177)，1.832 × 0.386 × 0.21
  await shoot([-0.40, 3.10, 2.18], [-0.40, 1.95, 2.18], 20, 'b09_top', false);
  await shoot([-1.45, 2.55, 1.55], [-0.40, 1.90, 2.20], 34, 'b09_iso', false);
  await shoot([0.70, 2.45, 1.35], [-0.40, 1.92, 2.18], 34, 'b09_iso2', false);
  await shoot([-0.40, 2.35, 1.62], [-0.40, 1.98, 2.18], 26, 'b09_front', false);

  await b.close();
})();
