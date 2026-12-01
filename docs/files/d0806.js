const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
  await pg.goto('http://127.0.0.1:8123/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  const d = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE;
    for (const n of ['RIG_J1','RIG_J2','RIG_J3','RIG_J4','RIG_J5','RIG_J6']) { const o=v.root.getObjectByName(n); if(o) o.rotation.set(0,0,0); }
    v.scene.updateMatrixWorld(true);
    const ax = v.root.getObjectByName('RIG_J1').getWorldPosition(new T.Vector3());
    const out = [];
    v.scene.traverse(o => {
      if (!o.isMesh || !o.visible) return;
      if (/^IRB_|^FLOW_TOOL/.test(o.name || '')) return;
      const bb = new T.Box3().setFromObject(o);
      if (bb.isEmpty()) return;
      // 水平面上包围盒到轴的最小距离
      const dx = Math.max(bb.min.x - ax.x, 0, ax.x - bb.max.x);
      const dz = Math.max(bb.min.z - ax.z, 0, ax.z - bb.max.z);
      const r = Math.hypot(dx, dz);
      const yOverlap = Math.min(bb.max.y, 3.0) - Math.max(bb.min.y, 2.05);
      if (r < 0.45 && yOverlap > 0) out.push({ n: o.name || '(无名)', r: +r.toFixed(3), y: [+bb.min.y.toFixed(2), +bb.max.y.toFixed(2)] });
    });
    out.sort((a, b) => a.r - b.r);
    return { axis: [+ax.x.toFixed(2), +ax.z.toFixed(2)], near: out.slice(0, 12) };
  });
  console.log(JSON.stringify(d, null, 1));
  await b.close();
})();
