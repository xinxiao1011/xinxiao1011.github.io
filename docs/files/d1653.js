/* 流程九逐段截图（第 91 轮）
 * 用法：node s9_shot.js <seg> <out.png> [cam]
 *   seg  = 0..11（流程九 12 段，跑到该段中段截一张）
 *   cam  = side（默认，从 −x 侧看碰撞块与机械手）/ top（俯视）/ near（近景）
 */
const puppeteer = require('puppeteer-core');
const SEG = parseInt(process.argv[2] || '0');
const OUT = process.argv[3] || ('_s9_' + SEG + '.png');
const CAM = process.argv[4] || 'side';

(async () => {
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 600000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'],
  });
  const pg = await b.newPage();
  await pg.setViewport({ width: 1500, height: 940 });
  await pg.goto('http://127.0.0.1:8137/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 700));

  const st = await pg.evaluate((SEG, CAM) => {
    const v = window.__twin, a = v.flowAction, THREE = window.__THREE;
    a.trigger();
    let guard = 0;
    // 跑到流程九（stage 8）目标段
    while (a.active && !(a.stage === 8 && a.seg >= SEG) && guard < 30000) { a.update(1 / 60); guard++; }
    // 在该段里再走一半，取中间状态
    if (a.stage === 8 && a.seg === SEG) {
      const dur = 0.6;                    // 随便推进一点，落到段中部
      for (let i = 0; i < 20 && a.active && a.seg === SEG; i++) a.update(dur / 20);
    }
    a.active = false;
    a.paused = true;
    v.scene.updateMatrixWorld(true);

    // 相机
    const tgt = new THREE.Vector3(0.93, 2.05, 1.55);
    if (CAM === 'top') v.camera.position.set(0.95, 3.9, 1.60);
    else if (CAM === 'near') v.camera.position.set(0.15, 2.45, 1.05);
    else v.camera.position.set(-0.55, 2.35, 0.95);
    v.controls.target.copy(tgt);
    v.camera.lookAt(tgt);
    v.controls.update();

    const jaw = new THREE.Box3().setFromObject(v.unloadArm.meshes.pla);
    return {
      guard, stage: a.stage, seg: a.seg,
      box: a.box.position.toArray().map(n => +n.toFixed(4)),
      boxRotY: +(a.box.rotation.y * 57.2958).toFixed(1),
      jawCenter: jaw.getCenter(new THREE.Vector3()).toArray().map(n => +n.toFixed(4)),
      jawBottom: +jaw.min.y.toFixed(4),
      armYaw: +(v.unloadArm.group.rotation.y * 57.2958).toFixed(1),
    };
  }, SEG, CAM);

  await new Promise(r => setTimeout(r, 500));
  await pg.screenshot({ path: OUT });
  console.log(JSON.stringify(st));
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
