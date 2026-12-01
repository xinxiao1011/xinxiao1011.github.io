const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 900 });
  pg.on('pageerror', e => console.log('ERR>', e.message));
  await pg.goto('http://127.0.0.1:8123/tools/qa/stl_view.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 600));
  const d = await pg.evaluate(() => {
    const { cam, renderer } = window.__dbg;
    const f = a => a.map(v => (v === null || Number.isNaN(v) ? 'NaN' : +v.toFixed(2)));
    return {
      proj: f(cam.projectionMatrix.elements),
      mwi: f(cam.matrixWorldInverse.elements),
      mw: f(cam.matrixWorld.elements),
      up: cam.up.toArray(), left: cam.left, right: cam.right, near: cam.near, far: cam.far, zoom: cam.zoom,
      rinfo: renderer.info.render, progs: renderer.info.programs.length,
    };
  });
  console.log(JSON.stringify(d, null, 1));
  await b.close();
})();
