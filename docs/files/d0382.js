const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 900 });
  await pg.goto('http://127.0.0.1:8123/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 400));
  const d = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE;
    const out = { normalizeScale: v.normalizeScale, rootScale: v.root.scale.x, rigs: {} };
    for (const n of ['RIG_J1', 'RIG_J2', 'RIG_J3', 'RIG_J6']) {
      const o = v.root.getObjectByName(n);
      out.rigs[n] = o.getWorldPosition(new T.Vector3()).toArray().map(x => +x.toFixed(3));
    }
    out.parts = {};
    for (const n of ['IRB_BASE', 'IRB_J1', 'IRB_J2_ARM', 'IRB_J3_FORE', 'IRB_J4_WRIST', 'IRB_J6_FLANGE']) {
      const o = v.root.getObjectByName(n);
      if (!o) { out.parts[n] = 'MISSING'; continue; }
      const bb = new T.Box3().setFromObject(o);
      out.parts[n] = {
        min: bb.min.toArray().map(x => +x.toFixed(2)), max: bb.max.toArray().map(x => +x.toFixed(2)),
        sz: bb.getSize(new T.Vector3()).toArray().map(x => +x.toFixed(2)),
        pos: o.getWorldPosition(new T.Vector3()).toArray().map(x => +x.toFixed(2)),
        rotX: +(o.rotation.x * 180 / Math.PI).toFixed(1),
      };
    }
    return out;
  });
  console.log(JSON.stringify(d, null, 1));
  await b.close();
})();
