/* 第 171 轮：流程八落到传送带后的盒盖贴合特写 */
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const OUT = 'tools/qa/_scratch/round171/belt/';
fs.mkdirSync(OUT, { recursive: true });
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new',
    args: ['--no-sandbox', '--enable-gpu', '--use-gl=angle', '--use-angle=swiftshader', '--ignore-gpu-blocklist'], protocolTimeout: 900000 });
  const pg = await b.newPage(); await pg.setViewport({ width: 1000, height: 800 });
  pg.on('pageerror', e => console.log('ERR ' + e.message));
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await wait(1500);
  const info = await pg.evaluate(() => {
    const v = window.__twin, fa = v.flowAction;
    v.toggleLabels(false);
    const orig = fa.update.bind(fa); fa.update = () => {}; fa.trigger();
    let n = 0;
    while (n < 40000) { orig(0.0333); n++; if (fa.stage === 7 && fa.seg >= 12) break; if (!fa.active) break; }
    v.scene.updateMatrixWorld(true);
    const T = window.__THREE, bb = new T.Box3().setFromObject(fa.box);
    return { n, stage: fa.stage, seg: fa.seg, c: [(bb.min.x + bb.max.x) / 2, bb.max.y, (bb.min.z + bb.max.z) / 2],
      dTop: +(((fa.lid.position.y - fa.box.position.y) - 0.0681) * 1000).toFixed(3) };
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
    await wait(200); await pg.screenshot({ path: OUT + name + '.png' });
  };
  await shot('belt_iso', [cx - 0.45, cy + 0.30, cz + 0.45], [cx, cy - 0.05, cz], 26);
  await shot('belt_front', [cx, cy + 0.10, cz + 0.55], [cx, cy - 0.03, cz], 22);
  await b.close();
})();
