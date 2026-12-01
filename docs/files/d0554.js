/* 三根气缸 / 传感器的现状截图（加支架前） */
const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 600000, args: ['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1400, height: 900 });
  await pg.goto('http://127.0.0.1:8137/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 1200));
  const views = {
    iso:   { pos: [-0.30, 2.30, 2.55], tgt: [-0.63, 2.04, 1.90], fov: 30 },
    front: { pos: [-0.63, 2.10, 2.38], tgt: [-0.63, 2.04, 1.90], fov: 26 },
    side:  { pos: [-1.15, 2.10, 2.02], tgt: [-0.63, 2.04, 1.94], fov: 30 },
    low:   { pos: [-0.63, 1.96, 2.34], tgt: [-0.63, 2.03, 1.90], fov: 28 },
  };
  for (const [k, vw] of Object.entries(views)) {
    await pg.evaluate((vw) => {
      const v = window.__twin, THREE = window.__THREE;
      v.setAnimationPlaying(false);
      v.controls.minDistance = 0.05;
      v.camera.fov = vw.fov; v.camera.updateProjectionMatrix();
      const tgt = new THREE.Vector3(...vw.tgt);
      v.camera.position.set(...vw.pos);
      v.controls.target.copy(tgt); v.camera.lookAt(tgt); v.controls.update();
    }, vw);
    await new Promise(r => setTimeout(r, 350));
    await pg.screenshot({ path: '_cyl_' + k + '.png' });
  }
  console.log('ok');
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
