/* 第 172 轮：夹取三个瞬间（张开 137.7 → 收拢中 → 夹紧 109.0） */
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const OUT = 'tools/qa/_scratch/round172/seq/';
fs.mkdirSync(OUT, { recursive: true });
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new',
    args: ['--no-sandbox', '--enable-gpu', '--use-gl=angle', '--use-angle=swiftshader', '--ignore-gpu-blocklist'], protocolTimeout: 900000 });
  const pg = await b.newPage(); await pg.setViewport({ width: 1000, height: 820 });
  pg.on('pageerror', e => console.log('ERR ' + e.message));
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await wait(1500);
  const info = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, fa = v.flowAction;
    v.toggleLabels(false);
    const orig = fa.update.bind(fa); fa.update = () => {};
    fa.trigger();
    let n = 0;
    while (n < 60000) { orig(0.0333); n++; if (fa.stage === 8 && fa.seg >= 5) break; }
    fa.update = () => {};
    v.scene.updateMatrixWorld(true);
    const bb = new T.Box3().setFromObject(fa.box); const c = bb.getCenter(new T.Vector3());
    return { c: [c.x, c.y, c.z] };
  });
  const [cx, cy, cz] = info.c;
  const shot = async (name, jaw) => {
    await pg.evaluate((jaw, p, t, f) => {
      const v = window.__twin, T = window.__THREE, arm = v.unloadArm;
      arm.setCyl(0); arm.setJaw(jaw); arm.setExt(118.8);
      arm.group.rotation.y = 92.24 * Math.PI / 180;
      arm.group.updateMatrixWorld(true);
      v.controls.enabled = false; v._autoFrame = false;
      v.camera.up.set(0, 1, 0); v.camera.position.set(p[0], p[1], p[2]);
      v.camera.fov = f; v.camera.near = 0.01; v.camera.far = 60; v.camera.updateProjectionMatrix();
      v.controls.target.set(t[0], t[1], t[2]); v.camera.lookAt(new T.Vector3(t[0], t[1], t[2])); v.camera.updateMatrixWorld(true);
    }, jaw, [cx - 0.34, cy + 0.30, cz + 0.42], [cx, cy - 0.02, cz], 24);
    await wait(260); await pg.screenshot({ path: OUT + name + '.png' });
  };
  await shot('1_open', 10.88);
  await shot('2_mid', 7.9);
  await shot('3_clamp', 4.86);
  await b.close();
})();
