/* 第 159 轮 j：把流程盒盒体染成洋红，看用户机位下那块"灰面"是否变洋红（判定它到底是谁） */
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const DIR = 'tools/qa/_scratch/round159';
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'], protocolTimeout: 900000 });
  const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 760 });
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await new Promise(r => setTimeout(r, 1500));
  const setup = async (bodyColor, plateColor, name) => {
    await pg.evaluate(({ bodyColor, plateColor }) => {
      const v = window.__twin;
      v._autoFrame = false; v.controls.enabled = false;
      v.camera.fov = 30; v.camera.updateProjectionMatrix();
      v.camera.position.set(0.88, 2.30, 0.62);
      v.controls.target.set(1.235, 2.10, 0.02);
      v.camera.lookAt(v.controls.target); v.controls.update(); v.camera.updateMatrixWorld(true);
      const lb = document.querySelector('.lb-layer'); if (lb) lb.style.display = 'none';
      const body = v.scene.getObjectByName('流程盒_盒体');
      body.material = body.material.clone();
      body.material.color.set(bodyColor);
      body.material.emissive = new window.__THREE.Color(bodyColor).multiplyScalar(0.25);
      const plate = v.scene.getObjectByName('工作台_工装03');
      plate.material = plate.material.clone();
      plate.material.color.set(plateColor);
      plate.material.emissive = new window.__THREE.Color(plateColor).multiplyScalar(0.15);
      v.renderer.render(v.scene, v.camera);
    }, { bodyColor, plateColor });
    await new Promise(r => setTimeout(r, 400));
    await pg.screenshot({ path: DIR + '/' + name + '.png' });
  };
  await setup(0xff00ff, 0xf6f7f3, 'j1_body_magenta');   // 盒体洋红，底板保持白
  await setup(0xa80f16, 0x00ff88, 'j2_plate_green');    // 盒体回红，底板荧光绿
  await b.close();
})();
