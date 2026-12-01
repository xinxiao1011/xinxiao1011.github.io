const puppeteer = require('puppeteer-core'), path = require('path');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1440, height: 900 });
  const errs = []; pg.on('pageerror', e => errs.push(String(e).slice(0, 160)));
  pg.on('console', m => { const t = m.text(); if (/ABB|手臂|缺失|标注/.test(t)) console.log('LOG>', t.slice(0, 160)); });
  const t0 = Date.now();
  await pg.goto('http://127.0.0.1:8123/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  console.log('load', ((Date.now() - t0) / 1000).toFixed(2) + 's', 'errors', errs.length ? errs : 'none');
  const info = await pg.evaluate(() => {
    const v = window.__twin;
    const names = ['IRB_BASE', 'IRB_J1', 'IRB_J2_ARM', 'IRB_J2_ARM_red', 'IRB_J3_FORE', 'IRB_J4_WRIST', 'IRB_J3_WRISTBACK', 'IRB_J6_FLANGE'];
    const r = {};
    for (const n of names) {
      const o = v.root.getObjectByName(n);
      r[n] = o ? { parent: o.parent.name, tris: o.geometry ? Math.round((o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3) : 0, vis: o.visible } : 'MISSING';
    }
    let tris = 0; v.scene.traverse(o => { if (o.isMesh && o.visible) { const g = o.geometry; tris += g.index ? g.index.count / 3 : g.attributes.position.count / 3; } });
    return { parts: r, sceneTris: Math.round(tris / 1000) + 'k', armParts: v.armParts };
  });
  console.log(JSON.stringify(info, null, 1).slice(0, 1800));
  await new Promise(r => setTimeout(r, 500));
  await pg.screenshot({ path: path.join(ROOT, '_checks/arm99_default.png') });
  console.log('shot');
  await b.close();
})();
