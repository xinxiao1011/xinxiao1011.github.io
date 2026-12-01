/* 支架 / 传感器 组合特写 + 用户视角 */
const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 600000, args: ['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1400, height: 900 });
  await pg.goto('http://127.0.0.1:8137/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 1000));
  const views = {
    s2:    { pos: [-0.52, 2.13, 1.80], tgt: [-0.5773, 2.042, 1.926], fov: 24 },
    c2:    { pos: [-0.70, 2.14, 1.82], tgt: [-0.6245, 2.040, 1.926], fov: 24 },
    side:  { pos: [-0.475, 2.06, 1.95], tgt: [-0.5773, 2.040, 1.926], fov: 20 },
    user:  { pos: [-0.36, 2.42, 2.62], tgt: [-0.63, 2.03, 1.93], fov: 32 },
  };
  for (const [k, vw] of Object.entries(views)) {
    await pg.evaluate((vw) => {
      const v = window.__twin, THREE = window.__THREE;
      v.setAnimationPlaying(false);
      v.controls.minDistance = 0.03;
      v.camera.fov = vw.fov; v.camera.updateProjectionMatrix();
      const tgt = new THREE.Vector3(...vw.tgt);
      v.camera.position.set(...vw.pos);
      v.controls.target.copy(tgt); v.camera.lookAt(tgt); v.controls.update();
    }, vw);
    await new Promise(r => setTimeout(r, 350));
    await pg.screenshot({ path: '_b2_' + k + '.png' });
  }
  console.log('ok');
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
