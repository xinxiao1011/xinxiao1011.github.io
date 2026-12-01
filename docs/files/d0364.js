/* 第 171 轮：同一机位 A/B —— 旧位形（盖沿悬空 9.6）vs 新位形（盖沿落位） */
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const OUT = 'tools/qa/_scratch/round171/ab/';
fs.mkdirSync(OUT, { recursive: true });
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new',
    args: ['--no-sandbox', '--enable-gpu', '--use-gl=angle', '--use-angle=swiftshader', '--ignore-gpu-blocklist'], protocolTimeout: 900000 });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 760 });
  pg.on('pageerror', e => console.log('ERR ' + e.message));
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await wait(1500);
  const info = await pg.evaluate(() => {
    const v = window.__twin, fa = v.flowAction;
    v.toggleLabels(false);
    const orig = fa.update.bind(fa); fa.update = () => {}; fa.trigger();
    let n = 0;
    while (n < 40000) { orig(0.0333); n++; if (fa.stage === 6 && fa.seg >= 11) break; if (!fa.active) break; }
    v.scene.updateMatrixWorld(true);
    const T = window.__THREE, bb = new T.Box3().setFromObject(fa.box);
    return { c: [(bb.min.x + bb.max.x) / 2, bb.max.y, (bb.min.z + bb.max.z) / 2] };
  });
  const [cx, cy, cz] = info.c;
  const shot = async (name, lidY) => {
    await pg.evaluate((p, t, f, ly) => {
      const v = window.__twin, T = window.__THREE, fa = v.flowAction;
      fa.lid.position.y = ly;                 // 强制摆放对比位形
      v.scene.updateMatrixWorld(true);
      v.controls.enabled = false; v._autoFrame = false;
      v.camera.up.set(0, 1, 0); v.camera.position.set(p[0], p[1], p[2]);
      v.camera.fov = f; v.camera.near = 0.01; v.camera.far = 60; v.camera.updateProjectionMatrix();
      v.controls.target.set(t[0], t[1], t[2]); v.camera.lookAt(new T.Vector3(t[0], t[1], t[2])); v.camera.updateMatrixWorld(true);
    }, [cx - 0.16, cy + 0.50, cz + 0.52], [cx, cy - 0.03, cz], 26, lidY);
    await wait(220);
    await pg.screenshot({ path: OUT + name + '.png' });
  };
  await shot('A_old_2.14621', 2.14621);
  await shot('B_new_2.13661', 2.13661);
  await b.close();
})();
