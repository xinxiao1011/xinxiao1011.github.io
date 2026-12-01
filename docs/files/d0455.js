/* 第 173 轮：远距窄视角（近正交）看盒底接缝 */
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const OUT = 'tools/qa/_scratch/round173/seam2/';
fs.mkdirSync(OUT, { recursive: true });
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new',
    args: ['--no-sandbox', '--enable-gpu', '--use-gl=angle', '--use-angle=swiftshader', '--ignore-gpu-blocklist'], protocolTimeout: 900000 });
  const pg = await b.newPage(); await pg.setViewport({ width: 1100, height: 760 });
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
    while (n < 60000) { orig(0.0333); n++; if (fa.stage === 8 && fa.seg >= 10) break; if (!fa.active) break; }
    fa.update = () => {};
    v.scene.updateMatrixWorld(true);
    const bb = new T.Box3().setFromObject(fa.box);
    const c = bb.getCenter(new T.Vector3());
    return { c: [c.x, c.y, c.z], bot: bb.min.y };
  });
  const [cx, cy, cz] = info.c; const by = info.bot;
  const shot = async (name, p, t, f) => {
    await pg.evaluate((p, t, f) => {
      const v = window.__twin, T = window.__THREE;
      v.controls.enabled = false; v._autoFrame = false;
      v.camera.up.set(0, 1, 0); v.camera.position.set(p[0], p[1], p[2]);
      v.camera.fov = f; v.camera.near = 0.05; v.camera.far = 80; v.camera.updateProjectionMatrix();
      v.controls.target.set(t[0], t[1], t[2]); v.camera.lookAt(new T.Vector3(t[0], t[1], t[2])); v.camera.updateMatrixWorld(true);
    }, p, t, f);
    await wait(260); await pg.screenshot({ path: OUT + name + '.png' });
  };
  const T2 = [cx, by + 0.055, cz];
  await shot('z_far', [cx, by + 0.14, cz + 2.6], T2, 7);
  await shot('z_far_neg', [cx, by + 0.14, cz - 2.6], T2, 7);
  await shot('x_far', [cx + 2.6, by + 0.14, cz], T2, 7);
  console.log('bot=' + by.toFixed(4));
  await b.close();
})();
