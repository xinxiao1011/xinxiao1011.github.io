const puppeteer = require('puppeteer-core');
const D = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin/_checks/';
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1000, height: 800 });
  await pg.goto('http://127.0.0.1:8137/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 800));
  await pg.evaluate(() => {
    const v = window.__twin;
    v.labelLayer.style.display = 'none';
    v.camera.position.set(0.3004, 3.00, -1.10);
    v.controls.target.set(0.3004, 2.17, -1.2356);
    v.camera.updateMatrixWorld(true); v.camera.updateProjectionMatrix(); v.controls.update();
    v.scene.updateMatrixWorld(true);
  });
  const cases = [
    ['e0_dark_m005', 0x61666c, 0.05],
    ['e1_dark_m02', 0x61666c, 0.2],
    ['e2_mid_m005', 0x9aa2ab, 0.05],
    ['e3_red', 0xff2020, 0.05],
  ];
  for (const [name, color, metal] of cases) {
    await pg.evaluate(async (color, metal) => {
      const THREE = await import('/lib/three.module.min.js');
      const v = window.__twin;
      for (const m of v.cassetteBox) m.material = new THREE.MeshStandardMaterial({ color, roughness: 0.5, metalness: metal });
      v.renderer.render(v.scene, v.camera);
    }, color, metal);
    await new Promise(r => setTimeout(r, 200));
    await pg.screenshot({ path: D + name + '.png' });
  }
  console.log('done');
  await b.close();
})();
