/* 第 173 轮：成品桥1 槽口断面（有没有 24 mm 高的前唇会挡住低了 24 mm 的盒子） */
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
    const v = window.__twin, T = window.__THREE;
    const mm = x => +(x * 1000).toFixed(2);
    const dev = (x, z, y) => { const p = new T.Vector3(x, y, z); v.deviceRig.localToWorld(p); return p; };
    const rc = new T.Raycaster();
    const chute = v.root.getObjectByName('工作台_工装37');
    const hitsAt = (dx, dz, y0) => {
      const o = dev(dx, dz, y0); rc.set(o, new T.Vector3(0, -1, 0)); rc.far = 1.5;
      return rc.intersectObject(chute, true).filter(h => h.object.visible).map(h => mm(h.point.y));
    };
    const rows = [];
    for (const dz of [2.240, 2.260, 2.270, 2.2727, 2.275, 2.280, 2.300, 2.340, 2.400, 2.500, 2.700, 2.750])
      for (const dx of [-0.404, -0.470, -0.340]) rows.push({ dx, dz, y: [...new Set(hitsAt(dx, dz, 2.20))] });
    // 工装37 整体包围盒
    const bb = new T.Box3().setFromObject(chute);
    return { bb: { y: [mm(bb.min.y), mm(bb.max.y)], x: [mm(bb.min.x), mm(bb.max.x)], z: [mm(bb.min.z), mm(bb.max.z)] }, rows };
  });
  console.log('工装37 bbox y', out.bb.y, 'x', out.bb.x, 'z', out.bb.z);
  for (const r of out.rows) console.log('x=' + r.dx + ' z=' + r.dz + '  hits y=' + JSON.stringify(r.y));
  await b.close();
})();
