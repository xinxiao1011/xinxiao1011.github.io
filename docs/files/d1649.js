/* 流程十末态多角度特写（直接摆位，不跑流程，便于看细节） */
const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 900000, args: ['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1400, height: 880 });
  await pg.goto('http://127.0.0.1:8137/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 800));
  const views = {
    along: { pos: [-0.45, 2.34, 2.18], tgt: [-0.404, 1.97, 2.70], fov: 32 },
    diag:  { pos: [-0.72, 2.40, 2.20], tgt: [-0.404, 1.97, 2.70], fov: 32 },
    hi:    { pos: [-0.404, 2.62, 2.50], tgt: [-0.404, 1.96, 2.68], fov: 32 },
    back:  { pos: [-0.28, 2.30, 2.86], tgt: [-0.404, 1.97, 2.70], fov: 32 },
  };
  for (const [k, vw] of Object.entries(views)) {
    await pg.evaluate((vw) => {
      const v = window.__twin, THREE = window.__THREE, a = v.flowAction;
      v.setAnimationPlaying(false);
      if (v.mixer) v.mixer.setTime(0);
      v.controls.minDistance = 0.05;
      // 盒子摆到末态（与 #updateStage10 同一套数）
      a.box.position.set(-0.4039, 1.9911, 2.7085);
      a.box.rotation.set(0.1735, 0, 0);
      a.syncPayloadForShot && a.syncPayloadForShot();
      a.setPush(0);
      v.camera.fov = vw.fov; v.camera.updateProjectionMatrix();
      const tgt = new THREE.Vector3(...vw.tgt);
      v.camera.position.set(...vw.pos);
      v.controls.target.copy(tgt); v.camera.lookAt(tgt); v.controls.update();
    }, vw);
    await new Promise(r => setTimeout(r, 350));
    await pg.screenshot({ path: '_end_' + k + '.png' });
  }
  console.log('ok');
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
