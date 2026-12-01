const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'], protocolTimeout: 900000 });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 600 });
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  const out = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE;
    const caps = (v.cellCaps || []).map(c => ({ n: c.name, pos: [c.position.x, c.position.y, c.position.z], parent: c.parent && c.parent.name, vis: c.visible }));
    const b2 = v.scene.getObjectByName('补_盒台盒子_second_盒体');
    const bb = new T.Box3().setFromObject(b2);
    return { caps, box2: [bb.min.y, bb.max.y] };
  });
  console.log(JSON.stringify(out, null, 1));
  await b.close();
})();
