const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 900 });
  await pg.goto('http://127.0.0.1:8137/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 700));
  const out = await pg.evaluate(async () => {
    const THREE = await import('/lib/three.module.min.js');
    const v = window.__twin; v.scene.updateMatrixWorld(true);
    const SP = 0.00238555;
    const rows = [];
    v.root.traverse(o => {
      if (!o.isMesh) return;
      const bb = new THREE.Box3().setFromObject(o);
      const c = bb.getCenter(new THREE.Vector3()), sz = bb.getSize(new THREE.Vector3());
      // 只看立柱上方/周围 0.7 m 且不在桌面以下的件
      if (c.y < 2.0 || c.y > 2.9) return;
      const d = Math.hypot(c.x - 0.908, c.z - 2.177);
      if (d > 0.62) return;
      rows.push({ n: o.name, d: +d.toFixed(2),
        c: [c.x, c.y, c.z].map(n => +n.toFixed(3)),
        min: bb.min.toArray().map(n => +n.toFixed(3)), max: bb.max.toArray().map(n => +n.toFixed(3)),
        mm: [sz.x, sz.y, sz.z].map(n => Math.round(n / SP)) });
    });
    rows.sort((a, b) => a.d - b.d || a.c[1] - b.c[1]);
    return rows;
  });
  console.log(JSON.stringify(out, null, 1));
  await b.close();
})();
