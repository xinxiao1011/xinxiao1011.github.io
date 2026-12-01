/* 第 95 轮交付图：整体 + 气缸支架特写 + 传感器支架特写 */
const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 600000, args: ['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1500, height: 940 });
  await pg.goto('http://127.0.0.1:8137/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 1200));
  const views = {
    all:   { pos: [-0.22, 2.30, 2.66], tgt: [-0.63, 2.02, 1.90], fov: 34 },
    rod:   { pos: [-0.80, 2.16, 1.76], tgt: [-0.885, 2.040, 1.925], fov: 20 },
    sens:  { pos: [-0.47, 2.15, 1.78], tgt: [-0.5773, 2.040, 1.925], fov: 20 },
    diag:  { pos: [-0.94, 2.22, 1.99], tgt: [-0.885, 2.030, 1.921], fov: 20 },
    topx:  { pos: [-0.885, 2.34, 1.921], tgt: [-0.885, 2.028, 1.921], fov: 20 },
  };
  for (const [k, vw] of Object.entries(views)) {
    await pg.evaluate((vw) => {
      const v = window.__twin, THREE = window.__THREE;
      v.setAnimationPlaying(false);
      v.controls.minDistance = 0.04;
      v.camera.fov = vw.fov; v.camera.updateProjectionMatrix();
      const tgt = new THREE.Vector3(...vw.tgt);
      v.camera.position.set(...vw.pos);
      v.controls.target.copy(tgt); v.camera.lookAt(tgt); v.controls.update();
    }, vw);
    await new Promise(r => setTimeout(r, 400));
    await pg.screenshot({ path: '_fin_' + k + '.png' });
  }
  console.log('ok');
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
