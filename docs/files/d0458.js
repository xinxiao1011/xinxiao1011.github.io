/* 第 171 轮：扣盖过程逐帧特写（seg8 → seg12）+ 终态四机位
 * 手法：把 fa.update 换成空壳挡住渲染循环，另存 orig 手动步进 —— 这样每张截图都停在同一动作帧。
 */
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const OUT = 'tools/qa/_scratch/round171/cap/';
fs.mkdirSync(OUT, { recursive: true });
const wait = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new',
    args: ['--no-sandbox', '--enable-gpu', '--use-gl=angle', '--use-angle=swiftshader', '--ignore-gpu-blocklist'],
    protocolTimeout: 900000,
  });
  const pg = await b.newPage();
  await pg.setViewport({ width: 1000, height: 800 });
  const errs = [];
  pg.on('pageerror', e => errs.push('PAGEERROR ' + e.message));

  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await wait(1500);

  const info = await pg.evaluate(() => {
    const v = window.__twin, fa = v.flowAction;
    v.toggleLabels(false);
    const orig = fa.update.bind(fa);
    window.__step = d => orig(d);
    fa.update = () => {};                 // 冻结：渲染循环不再推进流程
    fa.trigger();
    let n = 0;
    while (n < 40000) { window.__step(0.0333); n++; if (fa.stage === 6 && fa.seg >= 8) break; if (!fa.active) break; }
    const T = window.__THREE;
    const bb = new T.Box3().setFromObject(fa.box);
    return { n, stage: fa.stage, seg: fa.seg, t: fa.elapsed, c: [(bb.min.x + bb.max.x) / 2, bb.max.y, (bb.min.z + bb.max.z) / 2] };
  });
  console.log('SEEK ' + JSON.stringify(info));

  const [cx, cy, cz] = info.c;
  const cam = async (pos, tgt, fov) => pg.evaluate((p, t, f) => {
    const v = window.__twin, T = window.__THREE;
    v.controls.enabled = false; v._autoFrame = false;
    v.camera.up.set(0, 1, 0);
    v.camera.position.set(p[0], p[1], p[2]);
    v.camera.fov = f; v.camera.near = 0.01; v.camera.far = 60;
    v.camera.updateProjectionMatrix();
    v.controls.target.set(t[0], t[1], t[2]);
    v.camera.lookAt(new T.Vector3(t[0], t[1], t[2]));
    v.camera.updateMatrixWorld(true);
  }, pos, tgt, fov);

  await cam([cx - 0.42, cy + 0.30, cz + 0.42], [cx, cy - 0.06, cz], 26);

  for (let k = 0; k < 30; k++) {
    await wait(140);
    await pg.screenshot({ path: OUT + 'f' + String(k).padStart(2, '0') + '.png' });
    const s = await pg.evaluate(() => {
      const fa = window.__twin.flowAction;
      for (let i = 0; i < 6; i++) window.__step(0.0333);
      return { stage: fa.stage, seg: fa.seg, t: +fa.elapsed.toFixed(2) };
    });
    if (s.seg >= 12 && s.stage === 6) { console.log('reached ' + JSON.stringify(s)); break; }
  }

  const shots = [
    ['z_iso', [cx - 0.42, cy + 0.30, cz + 0.42], 26, 0.06],
    ['z_left', [cx - 0.62, cy + 0.08, cz - 0.02], 22, 0.04],
    ['z_top', [cx + 0.0001, cy + 0.62, cz + 0.0001], 22, 0.03],
    ['z_high', [cx + 0.05, cy + 0.34, cz + 0.30], 20, -0.02],
  ];
  for (const [name, p, fov, dy] of shots) {
    await cam(p, [cx, cy - dy, cz], fov);
    await wait(200);
    await pg.screenshot({ path: OUT + name + '.png' });
  }

  console.log('frames done ' + JSON.stringify(errs.slice(0, 4)));
  await b.close();
})();
