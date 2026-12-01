/* 第 160 轮 b：两台摄像头现状近景（确认外形与周边关系） */
const puppeteer = require('puppeteer-core');
const DIR = 'tools/qa/_scratch/round160';
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'], protocolTimeout: 900000 });
  const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 860 });
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await new Promise(r => setTimeout(r, 1800));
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
    await new Promise(r => setTimeout(r, 600));
    await pg.screenshot({ path: DIR + '/' + name + '.png' });
    console.log('shot', name);
  };
  // 摄像头 1（工装67）中心约 (-0.76, 2.38, 0.96)
  await shoot([-2.15, 2.75, 1.95], [-0.76, 2.55, 0.95], 38, 'b1_cam1_iso');
  await shoot([-0.10, 2.40, 1.95], [-0.76, 2.62, 0.95], 38, 'b2_cam1_front');
  await shoot([-0.76, 3.55, 2.30], [-0.76, 2.75, 0.95], 38, 'b3_cam1_top');
  // 摄像头 2（工装41）中心约 (-2.18, 2.47, 0.01)
  await shoot([-2.55, 2.42, 0.60], [-2.18, 2.47, 0.01], 30, 'b4_cam2_iso');
  await shoot([-2.18, 2.20, 0.62], [-2.18, 2.47, 0.01], 30, 'b5_cam2_front');
  await shoot([-2.18, 2.75, 0.55], [-2.18, 2.50, 0.01], 30, 'b6_cam2_top');
  await b.close();
})();
