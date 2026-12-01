const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'], protocolTimeout: 900000 });
  const pg = await b.newPage(); await pg.setViewport({ width: 1600, height: 900 });
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await new Promise(r => setTimeout(r, 2500));
  const r1 = await pg.evaluate(() => {
    const v = window.__twin;
    return { dist: +v.camera.position.length().toFixed(1),
             op: v.labelLayer.style.opacity,
             computed: getComputedStyle(v.labelLayer).opacity,
             nLabels: v.labels.length,
             visible: v.labelsVisible };
  });
  const r2 = await pg.evaluate(async () => {
    const v = window.__twin;
    v._autoFrame = false;
    const t = v.controls.target.clone();
    const d = v.camera.position.clone().sub(t).multiplyScalar(0.2);
    v.camera.position.copy(t).add(d);
    v.camera.lookAt(t); v.camera.updateMatrixWorld(true);
    await new Promise(r => setTimeout(r, 600));
    return { dist: +v.camera.position.length().toFixed(1),
             op: v.labelLayer.style.opacity,
             computed: getComputedStyle(v.labelLayer).opacity };
  });
  console.log(JSON.stringify({ r1, r2 }));
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
