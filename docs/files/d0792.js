/* 默认视角 + 近距默认视角：核对传感器在气缸「画面右边」 */
const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 600000, args: ['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1500, height: 920 });
  await pg.goto('http://127.0.0.1:8137/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 1500));
  await pg.screenshot({ path: '_ir_default.png' });
  const cam = await pg.evaluate(() => {
    const v = window.__twin;
    return { pos: v.camera.position.toArray().map(n => +n.toFixed(3)), tgt: v.controls.target.toArray().map(n => +n.toFixed(3)) };
  });
  console.log('默认相机', JSON.stringify(cam));
  // 拉近到气缸组，保持默认视线方向（屏幕右 = +x）
  await pg.evaluate(() => {
    const v = window.__twin, THREE = window.__THREE;
    v.setAnimationPlaying(false);
    v.controls.minDistance = 0.2;
    const tgt = new THREE.Vector3(-0.62, 2.04, 1.93);
    const dir = new THREE.Vector3().subVectors(v.camera.position, v.controls.target).normalize();
    v.camera.position.copy(tgt).addScaledVector(dir, 1.35);
    v.camera.fov = 34; v.camera.updateProjectionMatrix();
    v.controls.target.copy(tgt); v.camera.lookAt(tgt); v.controls.update();
  });
  await new Promise(r => setTimeout(r, 400));
  await pg.screenshot({ path: '_ir_near.png' });
  console.log('ok');
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
