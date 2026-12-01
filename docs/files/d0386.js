const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
  await pg.goto('http://127.0.0.1:8123/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  const d = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE;
    const arm = new T.Box3();
    for (const n of ['IRB_BASE', 'IRB_J1', 'IRB_J2_ARM', 'IRB_J3_FORE', 'IRB_J4_WRIST', 'IRB_J6_FLANGE']) {
      const o = v.root.getObjectByName(n); if (o) arm.expandByObject(o);
    }
    arm.expandByScalar(0.05);
    const inside = [];
    v.scene.traverse(o => {
      if (!o.isMesh || !o.visible) return;
      if (/^IRB_|^FLOW_TOOL|^补_夹爪/.test(o.name || '')) return;
      const bb = new T.Box3().setFromObject(o);
      if (bb.isEmpty()) return;
      if (arm.containsBox(bb)) inside.push({ n: o.name, cn: o.userData.cn || '', sz: bb.getSize(new T.Vector3()).toArray().map(x => +x.toFixed(3)) });
    });
    return { armBox: [arm.min.toArray().map(x => +x.toFixed(2)), arm.max.toArray().map(x => +x.toFixed(2))], count: inside.length, inside: inside.slice(0, 20) };
  });
  console.log(JSON.stringify(d, null, 1).slice(0, 2200));
  await b.close();
})();
