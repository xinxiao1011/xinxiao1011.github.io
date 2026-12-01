const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'], protocolTimeout: 900000 });
  const pg = await b.newPage(); await pg.setViewport({ width: 1600, height: 900 });
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await new Promise(r => setTimeout(r, 2500));

  const shot = async (k, name) => {
    await pg.evaluate((k) => {
      const v = window.__twin;
      v._autoFrame = false;
      const t = v.controls.target.clone();
      const d = v.camera.position.clone().sub(t).multiplyScalar(k);
      v.camera.position.copy(t).add(d);
      v.camera.lookAt(t); v.camera.updateMatrixWorld(true);
      v.controls.update();
    }, k);
    await new Promise(r => setTimeout(r, 700));
    const st = await pg.evaluate(() => {
      const v = window.__twin;
      const el = v.labelLayer;
      return { dist: +v.camera.position.length().toFixed(1),
               op: el.style.opacity, disp: getComputedStyle(el).display,
               shown: [...el.children].filter(c => getComputedStyle(c).display !== 'none').length,
               parentIsStage: el.parentElement && el.parentElement.id };
    });
    await pg.screenshot({ path: 'tools/qa/_scratch/round147/z_' + name + '.png' });
    return st;
  };

  console.log('k=1.0', JSON.stringify(await shot(1.0, 'd257')));
  console.log('k=0.5', JSON.stringify(await shot(0.5, 'd128')));
  console.log('k=0.2', JSON.stringify(await shot(0.2, 'd51')));
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
