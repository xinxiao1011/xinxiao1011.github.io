const puppeteer = require('puppeteer-core');
const D = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin/_checks/';
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1000, height: 800 });
  await pg.goto('http://127.0.0.1:8137/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 800));
  const setup = () => pg.evaluate(() => {
    const v = window.__twin;
    v.labelLayer.style.display = 'none';
    v.camera.position.set(0.3004, 3.00, -1.10);
    v.controls.target.set(0.3004, 2.17, -1.2356);
    v.camera.updateMatrixWorld(true); v.camera.updateProjectionMatrix(); v.controls.update();
    v.scene.updateMatrixWorld(true);
  });
  await setup(); await new Promise(r => setTimeout(r, 200));
  await pg.screenshot({ path: D + 'd0.png' });

  await pg.evaluate(async () => {
    const THREE = await import('/lib/three.module.min.js');
    const v = window.__twin;
    for (const m of v.cassetteBox) m.material = new THREE.MeshBasicMaterial({ color: 0x61666c });
    v.renderer.render(v.scene, v.camera);
  });
  await new Promise(r => setTimeout(r, 200));
  await pg.screenshot({ path: D + 'd1.png' });

  await pg.evaluate(() => {
    const v = window.__twin;
    for (const m of v.cassetteBox) m.position.y += 0.25;   // 抬高 25cm
    v.scene.updateMatrixWorld(true);
  });
  await new Promise(r => setTimeout(r, 200));
  await pg.screenshot({ path: D + 'd2.png' });
  console.log('done');
  await b.close();
})();
