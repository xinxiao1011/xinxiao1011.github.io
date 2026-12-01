const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
  await pg.goto('http://127.0.0.1:8123/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  const d = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE;
    const j1 = v.root.getObjectByName('RIG_J1');
    const p = j1.getWorldPosition(new T.Vector3());
    const rc = new T.Raycaster(p.clone().add(new T.Vector3(0, 0.05, 0)), new T.Vector3(0, -1, 0), 0, 6);
    const hits = rc.intersectObjects(v.meshes, false).filter(h => h.object.visible).slice(0, 4)
      .map(h => ({ n: h.object.name, y: +h.point.y.toFixed(3), d: +h.distance.toFixed(3) }));
    // 机器人各件最低点
    const bb = new T.Box3();
    for (const n of ['IRB_BASE']) { const o = v.root.getObjectByName(n); if (o) bb.expandByObject(o); }
    // 旧手臂基座（被隐藏的）位置参考
    const oldBase = v.armHidden ? v.armHidden.slice(0, 6) : [];
    return { j1WorldY: +p.y.toFixed(3), hits, baseMinY: +bb.min.y.toFixed(3), baseMaxY: +bb.max.y.toFixed(3), oldBase };
  });
  console.log(JSON.stringify(d, null, 1));
  await b.close();
})();
