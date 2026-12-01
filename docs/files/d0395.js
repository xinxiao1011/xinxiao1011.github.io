/* 下料机械手整机外观（看横梁加长段是否自然） */
const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 600000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'],
  });
  const pg = await b.newPage();
  await pg.setViewport({ width: 1400, height: 880 });
  await pg.goto('http://127.0.0.1:8137/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 700));
  await pg.evaluate(() => {
    const v = window.__twin, THREE = window.__THREE;
    v.setAnimationPlaying(false);
    const tgt = new THREE.Vector3(0.62, 2.18, 2.16);
    v.camera.position.set(-0.45, 2.85, 1.15);
    v.controls.target.copy(tgt); v.camera.lookAt(tgt); v.controls.update();
    v.flowAction.reset();
  });
  await new Promise(r => setTimeout(r, 500));
  await pg.screenshot({ path: '_arm_rest.png' });
  await pg.evaluate(() => {
    const v = window.__twin, THREE = window.__THREE, arm = v.unloadArm;
    arm.group.rotation.y = THREE.MathUtils.degToRad(87.8); arm.setCyl(0); arm.setJaw(5.6);
    arm.group.updateMatrixWorld(true);
  });
  await new Promise(r => setTimeout(r, 300));
  await pg.screenshot({ path: '_arm_pick.png' });
  console.log('ok');
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
