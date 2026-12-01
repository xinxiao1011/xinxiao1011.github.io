/* 第 173 轮：同机位 A/B —— 旧落位（盒底 2.0364，悬空 24 mm）vs 新落位（盒底 2.0128，压实带面） */
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const OUT = 'tools/qa/_scratch/round173/ab/';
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
    const v = window.__twin, T = window.__THREE, fa = v.flowAction;
    v.toggleLabels(false);
    const orig = fa.update.bind(fa); fa.update = () => {};
    fa.trigger();
    let n = 0;
    while (n < 60000) { orig(0.0333); n++; if (fa.stage === 8 && fa.seg >= 10) break; }
    fa.update = () => {};
    v.scene.updateMatrixWorld(true);
    const bb = new T.Box3().setFromObject(fa.box);
    const c = bb.getCenter(new T.Vector3());
    window.__base = { boxY: fa.box.position.y, lidY: fa.lid ? fa.lid.position.y : null };
    return { c: [c.x, c.y, c.z], bot: bb.min.y, boxY: fa.box.position.y };
  });
  console.log('SEEK ' + JSON.stringify(info));
  const [cx, cy, cz] = info.c, by = info.bot;
  const place = async (delta) => {
    await pg.evaluate((d) => {
      const v = window.__twin, fa = v.flowAction;
      fa.box.position.y = window.__base.boxY + d;
      if (fa.lid && window.__base.lidY !== null) fa.lid.position.y = window.__base.lidY + d;
      v.scene.updateMatrixWorld(true);
    }, delta);
  };
  const cam = async (p, t, f) => {
    await pg.evaluate((p, t, f) => {
      const v = window.__twin, T = window.__THREE;
      v.controls.enabled = false; v._autoFrame = false;
      v.camera.up.set(0, 1, 0); v.camera.position.set(p[0], p[1], p[2]);
      v.camera.fov = f; v.camera.near = 0.01; v.camera.far = 80; v.camera.updateProjectionMatrix();
      v.controls.target.set(t[0], t[1], t[2]); v.camera.lookAt(new T.Vector3(t[0], t[1], t[2])); v.camera.updateMatrixWorld(true);
    }, p, t, f);
    await wait(230);
  };
  const views = [
    ['v1', [cx - 0.26, by + 0.12, cz - 0.42], [cx, by + 0.02, cz], 22],
    ['v2', [cx - 0.34, by + 0.20, cz - 0.30], [cx + 0.02, by + 0.02, cz], 24],
    ['v3', [cx + 0.02, by + 0.16, cz - 0.50], [cx, by + 0.01, cz], 20],
  ];
  for (const [nm, p, t, f] of views) {
    await cam(p, t, f);
    await place(0.0236); await pg.screenshot({ path: OUT + nm + '_A_old.png' });
    await place(0); await pg.screenshot({ path: OUT + nm + '_B_new.png' });
  }
  await b.close();
})();
