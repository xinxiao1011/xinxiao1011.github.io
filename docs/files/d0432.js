/* 第 95 轮交付图（最终版）：整排 3 缸 + 3 传感器 + 6 只蓝色支架 */
const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 600000, args: ['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1500, height: 940 });
  await pg.goto('http://127.0.0.1:8137/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 1200));

  const views = {
    // 整排：能同时看到 3 根气缸 + 3 只传感器 + 6 只支架
    row:   { pos: [-0.34, 2.21, 2.28], tgt: [-0.63, 2.030, 1.921], fov: 32 },
    // 一只气缸 + 一只传感器
    pair:  { pos: [-0.50, 2.15, 1.83], tgt: [-0.63, 2.032, 1.921], fov: 24 },
    // 沿轴方向看三只支架站成一排
    along: { pos: [-0.30, 2.10, 1.95], tgt: [-0.90, 2.032, 1.921], fov: 26 },
  };
  for (const [k, vw] of Object.entries(views)) {
    await pg.evaluate((vw) => {
      const v = window.__twin, THREE = window.__THREE;
      v.setAnimationPlaying(false);
      v.controls.minDistance = 0.03;
      v.camera.fov = vw.fov; v.camera.updateProjectionMatrix();
      const t = new THREE.Vector3(...vw.tgt);
      v.camera.position.set(...vw.pos);
      v.controls.target.copy(t); v.camera.lookAt(t); v.controls.update();
    }, vw);
    await new Promise(r => setTimeout(r, 400));
    await pg.screenshot({ path: '_dlv_' + k + '.png' });
  }
  console.log('ok');
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
