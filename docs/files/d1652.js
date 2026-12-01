/* 流程十逐段连拍（第 93 轮）：node s10_strip.js [cam] [segs]
 *   cam = side | end | top
 */
const puppeteer = require('puppeteer-core');
const CAM = process.argv[2] || 'side';
const SEGS = (process.argv[3] ? process.argv[3].split(',').map(Number) : [7, 8, 9, 10, 11, 12]);

(async () => {
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 1800000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'],
  });
  const pg = await b.newPage();
  await pg.setViewport({ width: 1400, height: 880 });
  await pg.goto('http://127.0.0.1:8137/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 700));

  await pg.evaluate((CAM) => {
    const v = window.__twin, a = v.flowAction, THREE = window.__THREE;
    v.setAnimationPlaying(false);
    if (v.mixer) v.mixer.setTime(0);
    a.trigger();
    v.controls.minDistance = 0.08;          // 特写：临时放开最近距离（默认 1 m）
    v.controls.maxDistance = 60;
    const tgt = new THREE.Vector3(-0.404, 1.97, 2.70);
    v.camera.fov = 32; v.camera.updateProjectionMatrix();
    if (CAM === 'top') v.camera.position.set(-0.404, 2.62, 2.50);
    else if (CAM === 'end') v.camera.position.set(-0.40, 2.34, 3.00);
    else if (CAM === 'push') v.camera.position.set(-0.78, 2.42, 2.14);
    else v.camera.position.set(-0.45, 2.34, 2.18);
    v.controls.target.copy(tgt);
    v.camera.lookAt(tgt);
    v.controls.update();
    window.__snap = () => {
      const box = a.box, bb = new THREE.Box3().setFromObject(box);
      return {
        stage: a.stage, seg: a.seg, active: a.active,
        box: box.position.toArray().map(n => +n.toFixed(4)),
        tiltDeg: +(box.rotation.x * 57.2958).toFixed(2),
        bbox: [bb.min.toArray().map(n => +n.toFixed(4)), bb.max.toArray().map(n => +n.toFixed(4))],
        push: +(a.pusher ? a.pusher.rod.scale.z : 0).toFixed(4),
      };
    };
  }, CAM);

  for (const k of SEGS) {
    const st = await pg.evaluate((k) => {
      const a = window.__twin.flowAction;
      let guard = 0;
      while (a.active && !(a.stage === 9 && a.seg >= k) && guard < 80000) { a.update(1 / 60); guard++; }
      const durs = [0.5, 2.2, 0.4, 1.4, 0.4, 3.2, 0.4, 0.5, 2.0, 0.9, 1.5, 0.6, 0.6];
      const want = (durs[k] || 1) * 0.62;
      let el = 0;
      while (a.active && a.stage === 9 && a.seg === k && el < want) { a.update(1 / 60); el += 1 / 60; }
      a.paused = true;
      window.__twin.scene.updateMatrixWorld(true);
      return window.__snap();
    }, k);
    await new Promise(r => setTimeout(r, 150));
    await pg.screenshot({ path: `_s10_${k}_${CAM}.png` });
    console.log('seg ' + k + ' ' + JSON.stringify(st));
    await pg.evaluate(() => { window.__twin.flowAction.paused = false; });
  }
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
