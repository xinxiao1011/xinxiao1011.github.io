/* 与用户截图同向的俯视（屏幕右 = +x）：核对"每根气缸右边一只传感器" */
const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 600000, args: ['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1400, height: 900 });
  await pg.goto('http://127.0.0.1:8137/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 1200));
  const views = {
    // 相机在 +z 上方、朝 −z 看 → 屏幕右 = +x（与标签编号方向一致）
    user:  { pos: [-0.62, 3.05, 2.95], tgt: [-0.62, 2.02, 1.93], fov: 40 },
    user2: { pos: [-0.62, 2.55, 2.75], tgt: [-0.62, 2.03, 1.96], fov: 34 },
  };
  for (const [k, vw] of Object.entries(views)) {
    await pg.evaluate((vw) => {
      const v = window.__twin, THREE = window.__THREE;
      v.setAnimationPlaying(false);
      v.controls.minDistance = 0.2;
      v.camera.fov = vw.fov; v.camera.updateProjectionMatrix();
      const tgt = new THREE.Vector3(...vw.tgt);
      v.camera.position.set(...vw.pos);
      v.controls.target.copy(tgt); v.camera.lookAt(tgt); v.controls.update();
    }, vw);
    await new Promise(r => setTimeout(r, 400));
    await pg.screenshot({ path: '_irv_' + k + '.png' });
  }
  console.log('ok');
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
