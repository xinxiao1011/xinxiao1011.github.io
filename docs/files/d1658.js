/* 第 171 轮：全流程扫「盒盖 vs 盒体」相对位姿，找出所有贴合异常的帧 */
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const OUT = 'tools/qa/_scratch/round171/';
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
  await pg.setViewport({ width: 1200, height: 800 });
  const errs = [];
  pg.on('pageerror', e => errs.push('PAGEERROR ' + e.message));
  pg.on('console', m => { if (m.type() === 'error') errs.push('CONSOLE ' + m.text()); });

  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await wait(1500);

  const res = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, fa = v.flowAction;
    const rows = [];
    const bb = new T.Box3(), bbL = new T.Box3();
    fa.trigger();
    let n = 0, lastLog = -9, lidKid = null;
    while (fa.active && n < 40000) {
      fa.update(0.0333); n++;
      if (fa.elapsed - lastLog < 0.25) continue;
      lastLog = fa.elapsed;
      if (!fa.lid || !fa.lid.visible || !fa.lid.children.length) continue;
      v.scene.updateMatrixWorld(true);
      bb.setFromObject(fa.box); bbL.setFromObject(fa.lid);
      const cx = (bb.min.x + bb.max.x) / 2, cz = (bb.min.z + bb.max.z) / 2;
      const lx = (bbL.min.x + bbL.max.x) / 2, lz = (bbL.min.z + bbL.max.z) / 2;
      // 世界 yaw（只取 y 分量）
      const p = new T.Vector3(), q1 = new T.Quaternion(), s1 = new T.Vector3();
      fa.box.matrixWorld.decompose(p, q1, s1);
      const yawBox = new T.Euler().setFromQuaternion(q1, 'YXZ').y;
      lidKid = fa.lid.children[0];
      lidKid.matrixWorld.decompose(p, q1, s1);
      const yawLid = new T.Euler().setFromQuaternion(q1, 'YXZ').y;
      rows.push({
        t: +fa.elapsed.toFixed(2), stage: fa.stage, seg: fa.seg,
        dx: +(((lx - cx)) * 1000).toFixed(2),
        dz: +(((lz - cz)) * 1000).toFixed(2),
        dy: +(((bbL.min.y - bb.max.y)) * 1000).toFixed(2),
        yaw: +((((yawLid - yawBox) * 180 / Math.PI + 540) % 360 - 180)).toFixed(2),
        lidSize: [+(bbL.max.x - bbL.min.x).toFixed(4), +(bbL.max.y - bbL.min.y).toFixed(4)],
      });
    }
    return rows;
  });

  // 打印异常点（|dx|,|dz| > 1 mm 或 |yaw| > 0.6° 或 |dy| > 0.5 mm）
  const bad = res.filter(r => Math.abs(r.dx) > 1 || Math.abs(r.dz) > 1 || Math.abs(r.yaw) > 0.6 || Math.abs(r.dy) > 0.5);
  console.log('TOTAL ' + res.length + '  BAD ' + bad.length);
  // 按段聚合
  const agg = new Map();
  for (const r of bad) {
    const k = r.stage + '/' + r.seg;
    const a = agg.get(k) || { k, n: 0, maxDx: 0, maxDz: 0, maxDy: 0, maxYaw: 0, t0: r.t, t1: r.t };
    a.n++; a.t1 = r.t;
    a.maxDx = Math.max(a.maxDx, Math.abs(r.dx)); a.maxDz = Math.max(a.maxDz, Math.abs(r.dz));
    a.maxDy = Math.max(a.maxDy, Math.abs(r.dy)); a.maxYaw = Math.max(a.maxYaw, Math.abs(r.yaw));
    agg.set(k, a);
  }
  for (const a of agg.values()) console.log('  stage/seg ' + a.k + '  n=' + a.n + '  t ' + a.t0 + '~' + a.t1 +
    '  |dx|max=' + a.maxDx.toFixed(2) + '  |dz|max=' + a.maxDz.toFixed(2) + '  |dy|max=' + a.maxDy.toFixed(2) + '  |yaw|max=' + a.maxYaw.toFixed(2));
  fs.writeFileSync(OUT + 'scan_lid.json', JSON.stringify(res, null, 0));
  console.log('errs ' + JSON.stringify(errs.slice(0, 5)));
  await b.close();
})();
