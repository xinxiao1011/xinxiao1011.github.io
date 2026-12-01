const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 600000, args: ['--no-sandbox','--use-angle=d3d11','--enable-gpu'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 600 });
  await pg.goto('http://127.0.0.1:8137/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  const r = await pg.evaluate(() => {
    const v = window.__twin, THREE = window.__THREE;
    const br = v.root.getObjectByName('工作台_工装37');
    const tri = br.geometry.index ? br.geometry.index.count / 3 : br.geometry.attributes.position.count / 3;
    const rc = new THREE.Raycaster(); const down = new THREE.Vector3(0, -1, 0); const p = new THREE.Vector3();
    const t0 = performance.now();
    let hits = 0;
    for (let k = 0; k < 100; k++) {
      for (let i = 0; i < 9; i++) {
        p.set(-0.4039 + (i % 3 - 1) * 0.055, 2.6, 2.5 + Math.floor(i / 3) * 0.055);
        rc.set(p, down);
        const h = rc.intersectObject(br, true);
        if (h.length) hits++;
      }
    }
    const t1 = performance.now();
    return { tri, msPer9: (t1 - t0) / 100, hits };
  });
  console.log(JSON.stringify(r));
  await b.close();
})();
