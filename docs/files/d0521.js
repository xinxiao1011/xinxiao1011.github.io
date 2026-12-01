/* 第 173 轮：流程十后段（推入斜槽 → 下滑）盒底四角 vs 槽面，查有没有角啃进槽底 */
const puppeteer = require('puppeteer-core');
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new',
    args: ['--no-sandbox', '--enable-gpu', '--use-gl=angle', '--use-angle=swiftshader', '--ignore-gpu-blocklist'], protocolTimeout: 900000 });
  const pg = await b.newPage(); await pg.setViewport({ width: 700, height: 500 });
  pg.on('pageerror', e => console.log('ERR ' + e.message));
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await wait(1000);
  const out = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, fa = v.flowAction;
    v.toggleLabels(false);
    const chute = v.root.getObjectByName('工作台_工装37');
    const rc = new T.Raycaster(); const down = new T.Vector3(0, -1, 0);
    const sz = 0.0545;
    const orig = fa.update.bind(fa); fa.update = () => {};
    fa.trigger();
    let n = 0;
    while (n < 90000) { orig(0.0333); n++; if (fa.stage === 9) break; if (!fa.active) break; }
    const rows = [];
    while (n < 120000) {
      orig(0.0333); n++;
      if (fa.stage > 9) break;
      v.scene.updateMatrixWorld(true);
      if (fa.seg < 7) continue;
      const m = fa.box.matrixWorld;
      let worst = 9, sum = 0, cnt = 0;
      for (const sx of [-1, 1]) for (const szz of [-1, 1]) {
        const p = new T.Vector3(sx * sz, -0.0585, szz * sz).applyMatrix4(m);
        const o = p.clone(); o.y = p.y + 1.2;
        rc.set(o, down); rc.far = 1.5;
        const h = rc.intersectObject(chute, true).filter(x => x.object.visible)[0];
        if (!h) continue;
        const g = (p.y - h.point.y) * 1000;
        worst = Math.min(worst, g); sum += g; cnt++;
      }
      rows.push({ seg: fa.seg, t: +fa.elapsed.toFixed(2), worst: +worst.toFixed(2), avg: cnt ? +(sum / cnt).toFixed(2) : null, tilt: +(fa.box.rotation.x * 180 / Math.PI).toFixed(2) });
    }
    const agg = new Map();
    for (const r of rows) { const k = 'seg' + r.seg; const o = agg.get(k) || { k, min: 99, max: -99, tilt: 0 }; o.min = Math.min(o.min, r.worst); o.max = Math.max(o.max, r.worst); o.tilt = r.tilt; agg.set(k, o); }
    return [...agg.values()];
  });
  for (const a of out) console.log(`${a.k}  四角最小间隙 ${a.min} … ${a.max} mm   倾角 ${a.tilt}°`);
  await b.close();
})();
