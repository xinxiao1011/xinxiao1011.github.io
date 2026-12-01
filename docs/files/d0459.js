/* 第 172 轮：流程九夹取瞬间多机位特写 */
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const OUT = 'tools/qa/_scratch/round172/cap/';
fs.mkdirSync(OUT, { recursive: true });
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new',
    args: ['--no-sandbox', '--enable-gpu', '--use-gl=angle', '--use-angle=swiftshader', '--ignore-gpu-blocklist'], protocolTimeout: 900000 });
  const pg = await b.newPage(); await pg.setViewport({ width: 1100, height: 900 });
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
    while (n < 60000) { orig(0.0333); n++; if (fa.stage === 8 && fa.seg >= 5) break; if (!fa.active) break; }
    // 冻结
    fa.update = () => {};
    v.scene.updateMatrixWorld(true);
    const bb = new T.Box3().setFromObject(fa.box);
    const c = bb.getCenter(new T.Vector3());
    window.__freeze = true;
    return { n, stage: fa.stage, seg: fa.seg, t: fa.elapsed, c: [c.x, c.y, c.z], sz: [bb.max.x-bb.min.x, bb.max.y-bb.min.y, bb.max.z-bb.min.z] };
  });
  console.log('SEEK ' + JSON.stringify(info));
  const [cx, cy, cz] = info.c;
  const shot = async (name, p, t, f) => {
    await pg.evaluate((p, t, f) => {
      const v = window.__twin, T = window.__THREE;
      v.controls.enabled = false; v._autoFrame = false;
      v.camera.up.set(0, 1, 0); v.camera.position.set(p[0], p[1], p[2]);
      v.camera.fov = f; v.camera.near = 0.01; v.camera.far = 60; v.camera.updateProjectionMatrix();
      v.controls.target.set(t[0], t[1], t[2]); v.camera.lookAt(new T.Vector3(t[0], t[1], t[2])); v.camera.updateMatrixWorld(true);
    }, p, t, f);
    await wait(250); await pg.screenshot({ path: OUT + name + '.png' });
  };
  const R = 0.55;
  await shot('iso', [cx - 0.38, cy + 0.36, cz + 0.40], [cx, cy - 0.02, cz], 24);
  await shot('front', [cx, cy + 0.06, cz + 0.62], [cx, cy - 0.02, cz], 20);
  await shot('back', [cx, cy + 0.06, cz - 0.62], [cx, cy - 0.02, cz], 20);
  await shot('left', [cx - 0.62, cy + 0.06, cz], [cx, cy - 0.02, cz], 20);
  await shot('right', [cx + 0.62, cy + 0.06, cz], [cx, cy - 0.02, cz], 20);
  await shot('top', [cx + 0.02, cy + 0.62, cz + 0.10], [cx, cy - 0.04, cz], 24);
  await b.close();
})();
