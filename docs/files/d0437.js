/* 第 95 轮交付复核 2：正面平视 / 斜 45° / 正上方俯视 —— 判断立板是否从槽口长出、底部是否藏进槽内 */
const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 600000, args: ['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1400, height: 900 });
  await pg.goto('http://127.0.0.1:8137/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 1200));

  const shot = async (name, pos, tgt, fov) => {
    await pg.evaluate(({ pos, tgt, fov }) => {
      const v = window.__twin, THREE = window.__THREE;
      v.setAnimationPlaying(false);
      v.controls.minDistance = 0.02;
      v.camera.fov = fov; v.camera.updateProjectionMatrix();
      const t = new THREE.Vector3(...tgt);
      v.camera.position.set(...pos);
      v.controls.target.copy(t); v.camera.lookAt(t); v.controls.update();
    }, { pos, tgt, fov });
    await new Promise(r => setTimeout(r, 350));
    await pg.screenshot({ path: name });
  };

  // 1) 正面平视（+z 方向，与轨面同高）：看立板立在型材上
  await shot('_p4_front.png', [-0.8845, 2.060, 1.690], [-0.8845, 2.030, 1.9210], 26);
  // 2) 斜 45° 稍远：气缸 + 传感器各一只的整体关系
  await shot('_p4_iso45.png', [-0.47, 2.16, 1.80], [-0.60, 2.030, 1.9210], 26);
  // 3) 正上方俯视（看槽口里长出来的立板）
  await shot('_p4_top.png', [-0.8845, 2.16, 1.9210], [-0.8845, 2.030, 1.9210], 22);
  console.log('ok');
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
