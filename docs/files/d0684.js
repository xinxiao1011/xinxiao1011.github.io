/* 夹爪与滑台接合处特写（cyl -50 / 0 对比） */
const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 600000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'],
  });
  const pg = await b.newPage();
  await pg.setViewport({ width: 1200, height: 800 });
  await pg.goto('http://127.0.0.1:8137/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 600));
  for (const [tag, cyl] of [['ref', -50], ['grip', 0]]) {
    await pg.evaluate((cyl) => {
      const v = window.__twin, THREE = window.__THREE, arm = v.unloadArm;
      v.setAnimationPlaying(false);
      arm.group.rotation.y = THREE.MathUtils.degToRad(87.8);
      arm.setCyl(cyl); arm.setJaw(5.6); arm.group.updateMatrixWorld(true);
      const bb = new THREE.Box3().setFromObject(arm.meshes.pla);
      const tgt = bb.getCenter(new THREE.Vector3());
      v.camera.position.set(tgt.x + 0.42, tgt.y + 0.30, tgt.z - 0.45);
      v.controls.target.copy(tgt); v.camera.lookAt(tgt); v.controls.update();
    }, cyl);
    await new Promise(r => setTimeout(r, 400));
    await pg.screenshot({ path: '_grip_' + tag + '.png' });
  }
  console.log('ok');
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
