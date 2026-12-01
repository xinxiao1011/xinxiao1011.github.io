/* 第 95 轮交付图（定稿）：默认视角 + 斜上 3/4 特写 */
const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 600000, args: ['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1500, height: 940 });
  await pg.goto('http://127.0.0.1:8137/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 1500));

  // 1) 默认视角（用户打开页面看到的）
  await pg.evaluate(() => { const v = window.__twin; v.setAnimationPlaying(false); });
  await new Promise(r => setTimeout(r, 500));
  await pg.screenshot({ path: '_dlv_default.png' });

  const views = {
    // 斜上 3/4：3 缸 + 3 传感器 + 6 支架
    over:  { pos: [-0.28, 2.28, 2.06], tgt: [-0.63, 2.028, 1.921], fov: 30 },
    // 两只 3/4 特写（气缸 2 + 传感器 2）
    duo:   { pos: [-0.46, 2.13, 1.90], tgt: [-0.60, 2.030, 1.921], fov: 22 },
  };
  for (const [k, vw] of Object.entries(views)) {
    await pg.evaluate((vw) => {
      const v = window.__twin, THREE = window.__THREE;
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
