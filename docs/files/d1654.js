/* 流程九逐段连拍（第 91 轮）：一次跑完，按段号各截一张
 * 用法：node s9_strip.js [cam]     cam = side | top | near
 */
const puppeteer = require('puppeteer-core');
const CAM = process.argv[2] || 'side';
const SEGS = (process.argv[3] ? process.argv[3].split(',').map(Number) : [2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);

(async () => {
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 900000,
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
    // 相机固定
    const tgt = new THREE.Vector3(0.92, 2.04, 1.47);
    if (CAM === 'top') v.camera.position.set(0.95, 3.35, 1.50);
    else if (CAM === 'near') v.camera.position.set(0.58, 2.20, 1.12);
    else v.camera.position.set(0.40, 2.34, 0.72);
    v.controls.target.copy(tgt);
    v.camera.lookAt(tgt);
    v.controls.update();
    window.__snap = () => {
      const jaw = new THREE.Box3().setFromObject(v.unloadArm.meshes.pla);
      return {
        stage: a.stage, seg: a.seg, active: a.active,
        box: a.box.position.toArray().map(n => +n.toFixed(3)),
        yaw: +(v.unloadArm.group.rotation.y * 57.2958).toFixed(1),
        jawC: jaw.getCenter(new THREE.Vector3()).toArray().map(n => +n.toFixed(3)),
        jawBot: +jaw.min.y.toFixed(3),
        held: a.held9,
      };
    };
  }, CAM);

  for (const k of SEGS) {
    const st = await pg.evaluate((k) => {
      const v = window.__twin, a = v.flowAction;
      let guard = 0;
      while (a.active && !(a.stage === 8 && a.seg >= k) && guard < 40000) { a.update(1 / 60); guard++; }
      // 落到该段 55% 处，取典型中间状态
      const durs = [0.5, 3.2, 0.6, 1.6, 1.4, 0.6, 1.2, 1.8, 1.0, 0.5, 0.9, 0.8];
      const want = (durs[k] || 1) * 0.55;
      let el = 0;
      while (a.active && a.stage === 8 && a.seg === k && el < want) { a.update(1 / 60); el += 1 / 60; }
      a.paused = true;
      v.scene.updateMatrixWorld(true);
      return window.__snap();
    }, k);
    await new Promise(r => setTimeout(r, 120));
    await pg.screenshot({ path: `_s9_${k}_${CAM}.png` });
    console.log('seg ' + k + ' ' + JSON.stringify(st));
    await pg.evaluate(() => { window.__twin.flowAction.paused = false; });
  }
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
