/* 隐藏横梁，单独看支架的 T 型螺母座 + 立板（剖面关系） */
const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 600000, args: ['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1400, height: 900 });
  await pg.goto('http://127.0.0.1:8137/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 1000));
  await pg.evaluate(() => {
    const v = window.__twin;
    v.setAnimationPlaying(false);
    const beam = v.root.getObjectByName('工作台_工装63');
    if (beam) beam.visible = false;                       // 只隐藏横梁，支架保持可见
    v.controls.minDistance = 0.03;
  });
  const views = {
    iso:  { pos: [-0.945, 2.10, 1.845], tgt: [-0.885, 2.028, 1.921], fov: 18 },
    side: { pos: [-0.72, 2.045, 1.921], tgt: [-0.885, 2.040, 1.921], fov: 16 },
  };
  for (const [k, vw] of Object.entries(views)) {
    await pg.evaluate((vw) => {
      const v = window.__twin, THREE = window.__THREE;
      v.camera.fov = vw.fov; v.camera.updateProjectionMatrix();
      const tgt = new THREE.Vector3(...vw.tgt);
      v.camera.position.set(...vw.pos);
      v.controls.target.copy(tgt); v.camera.lookAt(tgt); v.controls.update();
    }, vw);
    await new Promise(r => setTimeout(r, 350));
    await pg.screenshot({ path: '_cut_' + k + '.png' });
  }
  console.log('ok');
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
