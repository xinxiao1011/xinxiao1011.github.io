/* 流程十「推盒 / 松板」特写：跑到段 8、9 各拍一张 */
const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 1200000, args: ['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1300, height: 860 });
  await pg.goto('http://127.0.0.1:8137/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 700));
  await pg.evaluate(() => {
    const v = window.__twin, a = v.flowAction;
    v.setAnimationPlaying(false);
    if (v.mixer) v.mixer.setTime(0);
    v.controls.minDistance = 0.05;
    v.camera.fov = 30; v.camera.updateProjectionMatrix();
    a.trigger();
  });
  for (const [tag, seg, frac, cam] of [
    ['8_mid', 8, 0.5, [-0.404, 2.32, 2.06]],
    ['8_end', 8, 1.0, [-0.404, 2.32, 2.06]],
    ['9_early', 9, 0.15, [-0.404, 2.32, 2.20]],
  ]) {
    await pg.evaluate(({ seg, frac, cam }) => {
      const v = window.__twin, a = v.flowAction, THREE = window.__THREE;
      let g = 0;
      while (a.active && !(a.stage === 9 && a.seg >= seg) && g < 80000) { a.update(1 / 60); g++; }
      const durs = [0.5, 2.2, 0.4, 1.4, 0.4, 3.2, 0.4, 0.5, 2.0, 0.9, 1.5, 0.6, 0.6];
      let el = 0; const want = (durs[seg] || 1) * frac;
      while (a.active && a.stage === 9 && a.seg === seg && el < want) { a.update(1 / 60); el += 1 / 60; }
      a.paused = true;
      const tgt = new THREE.Vector3(-0.404, 2.02, a.box.position.z + 0.02);
      v.camera.position.set(...cam);
      v.controls.target.copy(tgt); v.camera.lookAt(tgt); v.controls.update();
      v.scene.updateMatrixWorld(true);
    }, { seg, frac, cam });
    await new Promise(r => setTimeout(r, 250));
    await pg.screenshot({ path: '_push_' + tag + '.png' });
    await pg.evaluate(() => { window.__twin.flowAction.paused = false; });
    console.log(tag + ' ok');
  }
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
