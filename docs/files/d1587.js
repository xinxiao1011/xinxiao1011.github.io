/* 第 173 轮：全流程回归（盒底落位修正后）+ 盒盖贴合校验
 * 1) 18018 帧跑完不报错；2) 盖上去之后，盖顶恒在「盒原点 + 0.0681」，横向偏移 < 1 mm；
 * 3) 终态（成品桥斜槽）出图。
 */
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const OUT = 'tools/qa/_scratch/round173/regress/';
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
  await pg.setViewport({ width: 1200, height: 850 });
  const errs = [];
  pg.on('pageerror', e => errs.push('PAGEERROR ' + e.message));
  pg.on('console', m => { if (m.type() === 'error') errs.push('CONSOLE ' + m.text()); });

  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await wait(1500);

  const res = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, fa = v.flowAction;
    const LID_OFF = 0.0681;
    const bad = [], stages = [];
    let n = 0, capped = false, worstY = 0, worstXZ = 0, worstAt = '';
    const lidMesh = () => (fa.lid && fa.lid.children.length ? fa.lid.children[0] : null);
    fa.trigger();
    while (fa.active && n < 40000) {
      fa.update(0.0333); n++;
      if (fa.stage !== 6 || fa.seg < 10) continue;      // 只看流程七扣盖之后
      if (!capped) { capped = true; stages.push(`扣盖完成 t=${fa.elapsed.toFixed(2)} seg=${fa.seg}`); }
      // 盒/盖都用载体位置（rig 局部），避免 matrixWorld 未刷新
      const dy = (fa.lid.position.y - fa.box.position.y) - LID_OFF;
      const dxz = Math.hypot(fa.lid.position.x - fa.box.position.x, fa.lid.position.z - fa.box.position.z);
      if (Math.abs(dy) > Math.abs(worstY)) { worstY = dy; worstAt = `stage${fa.stage}/seg${fa.seg} t=${fa.elapsed.toFixed(1)}`; }
      if (dxz > worstXZ) worstXZ = dxz;
      if (Math.abs(dy) > 0.002 || dxz > 0.002) {
        if (bad.length < 12) bad.push(`stage${fa.stage}/seg${fa.seg} t=${fa.elapsed.toFixed(2)} Δtop=${(dy * 1000).toFixed(2)}mm Δxz=${(dxz * 1000).toFixed(2)}mm`);
      }
    }
    v.scene.updateMatrixWorld(true);
    return {
      frames: n, elapsed: +fa.elapsed.toFixed(2), active: fa.active, stage: fa.stage, seg: fa.seg,
      worstTopErrMm: +(worstY * 1000).toFixed(3), worstXZErrMm: +(worstXZ * 1000).toFixed(3), worstAt,
      bad, stages,
      lidFinal: fa.lid.position.toArray().map(x => +x.toFixed(4)),
      boxFinal: fa.box.position.toArray().map(x => +x.toFixed(4)),
      parts: (window.__parts && window.__parts.length) || null,
    };
  });
  console.log(JSON.stringify(res, null, 1));
  console.log('errs ' + JSON.stringify(errs.slice(0, 6)));

  // 终态特写（斜槽上的成品）
  const shot = async (name, pos, tgt, fov) => {
    await pg.evaluate((p, t, f) => {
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
    await wait(220);
    await pg.screenshot({ path: OUT + name + '.png' });
  };
  const f = res.lidFinal;
  await shot('end_box', [f[0] - 0.42, f[1] + 0.34, f[2] + 0.40], [f[0], f[1] - 0.02, f[2]], 28);
  await shot('end_wide', [f[0] - 0.9, f[1] + 0.6, f[2] + 0.9], [f[0], f[1] - 0.04, f[2]], 34);
  await b.close();
})();
