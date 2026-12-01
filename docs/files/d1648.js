/* 把盒子摆到成品桥1 最末端，多角度出图对比用户截图 */
const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 600000, args: ['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1400, height: 900 });
  await pg.goto('http://127.0.0.1:8137/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 900));
  const info = await pg.evaluate(() => {
    const v = window.__twin, THREE = window.__THREE;
    v.setAnimationPlaying(false);
    v.flowAction.reset && v.flowAction.reset();
    const box = v.flowAction.box;
    const bb = new THREE.Box3().setFromObject(box);
    // 盒尺寸
    const sz = bb.getSize(new THREE.Vector3());
    const th = THREE.MathUtils.degToRad(10.0);
    const BOX_BOTTOM = 0.0585;
    const zEnd = 2.7567 - 0.055 * Math.cos(th);
    const yFloor = 1.9313;
    box.position.set(-0.4039, yFloor + 0.003 + BOX_BOTTOM * Math.cos(th), zEnd);
    box.rotation.set(th, 0, 0);
    v.flowAction.setPush(0.2794);
    const bb2 = new THREE.Box3().setFromObject(box);
    return { size: sz.toArray(), pos: box.position.toArray(), bb: [bb2.min.toArray(), bb2.max.toArray()], zEnd };
  });
  console.log(JSON.stringify(info, null, 1));
  const views = {
    user:  { pos: [-0.44, 2.16, 2.86], tgt: [-0.404, 1.99, 2.60] },
    user2: { pos: [-0.50, 2.20, 2.90], tgt: [-0.404, 1.99, 2.62] },
    side:  { pos: [-0.88, 2.02, 2.62], tgt: [-0.404, 1.99, 2.62] },
  };
  for (const [k, vw] of Object.entries(views)) {
    await pg.evaluate((vw) => {
      const v = window.__twin, THREE = window.__THREE;
      const tgt = new THREE.Vector3(...vw.tgt);
      v.camera.position.set(...vw.pos);
      v.controls.target.copy(tgt); v.camera.lookAt(tgt); v.controls.update();
    }, vw);
    await new Promise(r => setTimeout(r, 300));
    await pg.screenshot({ path: '_end_' + k + '.png' });
  }
  console.log('shots ok');
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
