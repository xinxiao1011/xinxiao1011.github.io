/* 蓝色支架特写（多角度） */
const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 600000, args: ['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1400, height: 900 });
  await pg.goto('http://127.0.0.1:8137/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 1000));
  const views = {
    // 单只（气缸 2 那只 + 传感器 2 那只）
    pair:  { pos: [-0.46, 2.16, 1.79], tgt: [-0.61, 2.045, 1.925], fov: 26 },
    close: { pos: [-0.565, 2.10, 1.88], tgt: [-0.5773, 2.045, 1.925], fov: 18 },
    along: { pos: [-0.60, 2.09, 2.14], tgt: [-0.60, 2.04, 1.90], fov: 26 },
    beam:  { pos: [-0.72, 2.12, 2.06], tgt: [-0.72, 2.03, 1.91], fov: 30 },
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
    await pg.screenshot({ path: '_brk_' + k + '.png' });
  }
  console.log('ok');
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
