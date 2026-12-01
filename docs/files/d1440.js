/* 第 156 轮 n：跑流程到「第三格已空」，看 142 那块红板是不是浮在空格里 */
const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'], protocolTimeout: 900000 });
  const pg = await b.newPage(); await pg.setViewport({ width: 1400, height: 850 });
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await new Promise(r => setTimeout(r, 1200));
  const st = await pg.evaluate(() => {
    const a = window.__twin.flowAction;
    a.trigger();
    for (let i = 0; i < 5200; i++) a.update(1 / 60);
    return { stage: a.stage, active: a.active };
  });
  console.log('stage', JSON.stringify(st));
  await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, rig = v.deviceRig;
    const W = a => { const p = new T.Vector3(a[0], a[1], a[2]); return rig ? rig.localToWorld(p) : p; };
    v._autoFrame = false; v.controls.enabled = false;
    v.camera.fov = 30; v.camera.updateProjectionMatrix();
    v.camera.position.copy(W([0.30, 2.46, -1.70])); v.controls.target.copy(W([0.05, 2.12, -1.236]));
    v.camera.lookAt(v.controls.target); v.controls.update(); v.camera.updateMatrixWorld(true);
    const lb = document.querySelector('.lb-layer'); if (lb) lb.style.display = 'none';
    v.renderer.render(v.scene, v.camera);
  });
  await new Promise(r => setTimeout(r, 400));
  await pg.screenshot({ path: 'tools/qa/_scratch/round156/n1_empty_cell.png' });
  await b.close();
})();
