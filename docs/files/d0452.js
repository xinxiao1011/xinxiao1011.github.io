/* 第 173 轮：修后场景照（落盒后 / 带面输送中） */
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
  const seek = async (stage, seg) => pg.evaluate((st, sg) => {
    const v = window.__twin, T = window.__THREE, fa = v.flowAction;
    // 每次重新从头跑（状态机要连续）
    const orig = fa.update.bind(fa); fa.update = () => {};
    fa.reset && fa.reset();
    fa.trigger();
    let n = 0;
    while (n < 90000) { orig(0.0333); n++; if (fa.stage === st && fa.seg >= sg) break; if (!fa.active) break; }
    fa.update = () => {};
    v.scene.updateMatrixWorld(true);
    const bb = new T.Box3().setFromObject(fa.box);
    const c = bb.getCenter(new T.Vector3());
    return { c: [c.x, c.y, c.z], bot: bb.min.y, stage: fa.stage, seg: fa.seg, t: +fa.elapsed.toFixed(1) };
  }, stage, seg);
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
  let s = await seek(8, 10);
  console.log('placed ' + JSON.stringify(s));
  let [cx, cy, cz] = s.c;
  await shot('placed_wide', [cx + 0.95, cy + 0.42, cz - 0.85], [cx, cy - 0.02, cz], 30);
  await shot('placed_close', [cx - 0.02, cy + 0.20, cz - 0.62], [cx, cy - 0.03, cz], 24);
  s = await seek(9, 3);
  console.log('cam2 ' + JSON.stringify(s));
  [cx, cy, cz] = s.c;
  await shot('cam2', [cx + 0.55, cy + 0.35, cz - 0.55], [cx, cy - 0.02, cz], 30);
  await b.close();
})();
