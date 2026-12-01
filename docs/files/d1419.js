/* 第 155 轮 t：贴着盒底拍，确认盒子与黑胶带之间有没有可见缝隙 */
const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'], protocolTimeout: 900000 });
  const pg = await b.newPage(); await pg.setViewport({ width: 1400, height: 800 });
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await new Promise(r => setTimeout(r, 900));
  await pg.evaluate(() => {
    const a = window.__twin.flowAction;
    a.trigger();
    let g = 0; while (a.active && a.stage < 9 && g < 60000) { a.update(1/60); g++; }
    for (let i = 0; i < 140; i++) a.update(1/60);
  });
  const shoot = async (pos, tgt, fov, name) => {
    await pg.evaluate(({ pos, tgt, fov }) => {
      const v = window.__twin, T = window.__THREE, rig = v.deviceRig;
      const W = a => { const p = new T.Vector3(a[0], a[1], a[2]); return rig ? rig.localToWorld(p) : p; };
      const P = W(pos), Q = W(tgt);
      v._autoFrame = false; v.controls.enabled = false;
      v.camera.fov = fov; v.camera.updateProjectionMatrix();
      v.camera.position.copy(P); v.controls.target.copy(Q);
      v.camera.lookAt(Q); v.controls.update(); v.camera.updateMatrixWorld(true);
      const lb = document.querySelector('.lb-layer'); if (lb) lb.style.display = 'none';
      v.renderer.render(v.scene, v.camera);
    }, { pos, tgt, fov });
    await new Promise(r => setTimeout(r, 400));
    await pg.screenshot({ path: 'tools/qa/_scratch/round155/' + name + '.png' });
  };
  // 盒中心约 (0.245, 2.09, 2.171)；贴地带面 y≈2.01 平视
  await shoot([0.245, 2.06, 1.93], [0.245, 2.06, 2.20], 26, 's_box_edge');
  await shoot([0.60, 2.07, 1.98], [0.20, 2.06, 2.20], 28, 's_box_edge2');
  await b.close();
})();
