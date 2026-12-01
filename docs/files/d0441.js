/* 与用户数字孪生截图同向（从 +z 前方看三根气缸） */
const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 600000, args: ['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1400, height: 900 });
  await pg.goto('http://127.0.0.1:8137/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 1000));
  const views = {
    front: { pos: [-0.63, 2.11, 2.42], tgt: [-0.63, 2.04, 2.00], fov: 34 },
    top:   { pos: [-0.72, 2.46, 1.9290], tgt: [-0.72, 2.030, 1.9230], fov: 42 },
    side:  { pos: [-0.98, 2.10, 1.94], tgt: [-0.70, 2.043, 1.925], fov: 30 },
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
    await pg.screenshot({ path: '_bu_' + k + '.png' });
  }
  console.log('ok');
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
