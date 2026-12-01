/* 第 147c：验证「拉远看全楼、推近看设备」的取景链 */
const puppeteer = require('puppeteer-core');
const OUT = 'tools/qa/_scratch/round147/';
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox', '--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'], protocolTimeout: 900000 });
  const pg = await b.newPage(); await pg.setViewport({ width: 1600, height: 900 });
  const errs = [];
  pg.on('pageerror', e => errs.push('PAGEERROR ' + e.message));
  pg.on('console', m => { if (m.type() === 'error') errs.push('CONSOLE ' + m.text()); });
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await new Promise(r => setTimeout(r, 3200));

  const base = await pg.evaluate(() => {
    const v = window.__twin;
    return { pos: v.camera.position.toArray(), tgt: v.controls.target.toArray(),
             dist: v.camera.position.distanceTo(v.controls.target),
             calls: v.renderer.info.render.calls, tris: v.renderer.info.render.triangles };
  });
  console.log(JSON.stringify(base));
  await pg.screenshot({ path: OUT + 'c_00_default.png' });

  /* 沿同一条视线逐级推近（模拟滚轮） */
  const steps = [0.72, 0.50, 0.32, 0.20, 0.12, 0.06];
  for (let i = 0; i < steps.length; i++) {
    await pg.evaluate((k) => {
      const v = window.__twin;
      v._autoFrame = false;
      v.controls.enabled = false;
      const t = v.controls.target.clone();
      const d = v.camera.position.clone().sub(t).multiplyScalar(k);
      v.camera.position.copy(t).add(d);
      v.camera.lookAt(t);
      v.camera.updateMatrixWorld(true);
      v.controls.enabled = true;
    }, steps[i]);
    await new Promise(r => setTimeout(r, 420));
    await pg.screenshot({ path: OUT + 'c_' + String(i + 1).padStart(2, '0') + '_d' + Math.round(base.dist * steps[i]) + '.png' });
  }
  console.log('errs', JSON.stringify(errs.slice(0, 6)));
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
