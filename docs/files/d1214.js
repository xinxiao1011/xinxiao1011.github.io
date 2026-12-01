const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1000, height: 800 });
  await pg.goto('http://127.0.0.1:8137/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  const out = await pg.evaluate(async () => {
    const THREE = await import('/lib/three.module.min.js');
    const v = window.__twin; v.root.updateMatrixWorld(true);
    const f = n => { const o = v.root.getObjectByName(n); const bb = new THREE.Box3().setFromObject(o); const c = bb.getCenter(new THREE.Vector3());
      return { n, min: bb.min.toArray().map(x=>+x.toFixed(3)), max: bb.max.toArray().map(x=>+x.toFixed(3)), c: [c.x,c.y,c.z].map(x=>+x.toFixed(3)) }; };
    return { stage: f('工作台_工装02'), lamp: f('补_三色灯_顶盖'), lampDrop: v.lampDrop };
  });
  console.log(JSON.stringify(out, null, 1));
  await b.close();
})();
