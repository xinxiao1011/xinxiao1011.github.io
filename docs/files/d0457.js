/* 第 173 轮：流程十（盒子在带二上输送到摄像头2 下方）的贴合照 */
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const OUT = 'tools/qa/_scratch/round173/after/';
fs.mkdirSync(OUT, { recursive: true });
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new',
    args: ['--no-sandbox', '--enable-gpu', '--use-gl=angle', '--use-angle=swiftshader', '--ignore-gpu-blocklist'], protocolTimeout: 900000 });
  const pg = await b.newPage(); await pg.setViewport({ width: 1100, height: 820 });
  pg.on('pageerror', e => console.log('ERR ' + e.message));
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await wait(1500);
  const s = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, fa = v.flowAction;
    v.toggleLabels(false);
    const orig = fa.update.bind(fa); fa.update = () => {};
    fa.trigger();
    let n = 0;
    while (n < 90000) { orig(0.0333); n++; if (fa.stage === 9 && fa.seg >= 3) break; if (!fa.active) break; }
    fa.update = () => {};
    v.scene.updateMatrixWorld(true);
    const bb = new T.Box3().setFromObject(fa.box);
    const c = bb.getCenter(new T.Vector3());
    const rc = new T.Raycaster();
    rc.set(new T.Vector3(c.x, 2.6, c.z), new T.Vector3(0, -1, 0)); rc.far = 2;
    const hit = rc.intersectObjects(v.scene.children, true).filter(h => /运输带/.test(h.object.name))[0];
    return { c: [c.x, c.y, c.z], bot: bb.min.y, belt: hit ? hit.point.y : null, stage: fa.stage, seg: fa.seg, t: +fa.elapsed.toFixed(1) };
  });
  console.log(JSON.stringify(s));
  const [cx, cy, cz] = s.c;
  const shot = async (name, p, t, f) => {
    await pg.evaluate((p, t, f) => {
      const v = window.__twin, T = window.__THREE;
      v.controls.enabled = false; v._autoFrame = false;
      v.camera.up.set(0, 1, 0); v.camera.position.set(p[0], p[1], p[2]);
      v.camera.fov = f; v.camera.near = 0.01; v.camera.far = 80; v.camera.updateProjectionMatrix();
      v.controls.target.set(t[0], t[1], t[2]); v.camera.lookAt(new T.Vector3(t[0], t[1], t[2])); v.camera.updateMatrixWorld(true);
    }, p, t, f);
    await wait(250); await pg.screenshot({ path: OUT + name + '.png' });
  };
  await shot('cam2_wide', [cx + 0.75, cy + 0.30, cz - 0.75], [cx, cy - 0.03, cz], 30);
  await shot('cam2_low', [cx + 0.06, cy - 0.02, cz - 0.62], [cx, cy - 0.01, cz], 22);
  await b.close();
})();
