/* 第 173 轮：流程九落盒到传送带二 —— 盒子底面 vs 带面的贴合特写（多机位） */
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const OUT = 'tools/qa/_scratch/round173/cap/';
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
    while (n < 60000) { orig(0.0333); n++; if (fa.stage === 8 && fa.seg >= 10) break; if (!fa.active) break; }
    fa.update = () => {};
    v.scene.updateMatrixWorld(true);
    const bb = new T.Box3().setFromObject(fa.box);
    const c = bb.getCenter(new T.Vector3());
    // 找带面在盒底正下方的实际高度
    const rc = new T.Raycaster();
    const down = new T.Vector3(0, -1, 0);
    const p = new T.Vector3(c.x, 2.5, c.z);
    rc.set(p, down); rc.far = 3;
    const hit = rc.intersectObjects(v.scene.children, true).filter(h => h.object.visible && /运输带/.test(h.object.name))[0];
    return { c: [c.x, c.y, c.z], boxBottom: bb.min.y, beltTop: hit ? hit.point.y : null,
      gap: hit ? +( (bb.min.y - hit.point.y) * 1000 ).toFixed(2) : null,
      stage: fa.stage, seg: fa.seg, t: +fa.elapsed.toFixed(1) };
  });
  console.log('STATE ' + JSON.stringify(info));
  const [cx, cy, cz] = info.c;
  const shot = async (name, p, t, f) => {
    await pg.evaluate((p, t, f) => {
      const v = window.__twin, T = window.__THREE;
      v.controls.enabled = false; v._autoFrame = false;
      v.camera.up.set(0, 1, 0); v.camera.position.set(p[0], p[1], p[2]);
      v.camera.fov = f; v.camera.near = 0.01; v.camera.far = 60; v.camera.updateProjectionMatrix();
      v.controls.target.set(t[0], t[1], t[2]); v.camera.lookAt(new T.Vector3(t[0], t[1], t[2])); v.camera.updateMatrixWorld(true);
    }, p, t, f);
    await wait(240); await pg.screenshot({ path: OUT + name + '.png' });
  };
  // 盒底高度约 2.01，盒高 0.126：看「盒底—带面」这条缝
  await shot('side_low', [cx + 0.02, 2.06, cz + 0.60], [cx, 2.03, cz], 20);
  await shot('iso', [cx + 0.42, 2.20, cz + 0.48], [cx, 2.05, cz], 26);
  await shot('iso2', [cx + 0.45, 2.16, cz - 0.42], [cx, 2.04, cz], 26);
  await shot('front_low', [cx + 0.30, 1.99, cz + 0.40], [cx, 2.05, cz], 24);
  await b.close();
})();
