const puppeteer = require('puppeteer-core');
const OUT = 'tools/qa/_scratch/round148/';
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'], protocolTimeout: 900000 });
  const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 700 });
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await new Promise(r => setTimeout(r, 2600));
  await pg.evaluate(() => {
    document.querySelectorAll('.topbar,.panel,.toolbar,.hud,.card-info,.vp,.lb-layer').forEach(e => e.style.display = 'none');
    const s = document.getElementById('stage'); s.style.gridColumn = '1 / -1'; s.style.gridRow = '1 / -1';
    document.getElementById('app').style.gridTemplateColumns = '1fr';
    window.dispatchEvent(new Event('resize'));
    const v = window.__twin, T = window.__THREE;
    v._autoFrame = false; v.controls.enabled = false;
    v.camera.up.set(0, 1, 0);
    v.camera.position.set(0, 1.15, -9.6);
    v.camera.fov = 34; v.camera.near = 0.03; v.camera.far = 3000;
    v.camera.updateProjectionMatrix();
    v.controls.target.set(0, 1.0, -2.4);
    v.camera.lookAt(new T.Vector3(0, 1.0, -2.4));
    v.camera.updateMatrixWorld(true);
  });
  const shoot = async (name, sky, inten, fill) => {
    await pg.evaluate((sky, inten, fill) => {
      const v = window.__twin;
      v.scene.traverse(o => {
        if (o.isHemisphereLight) { o.color.set(sky); o.intensity = inten; }
        if (o.isDirectionalLight && o.color.getHex() === 0xffdfb8) o.intensity = fill;
      });
    }, sky, inten, fill);
    await new Promise(r => setTimeout(r, 450));
    await pg.screenshot({ path: OUT + 'k_' + name + '.png' });
  };
  await shoot('cur', '#93c5fd', 0.85, 0.45);
  await shoot('neut', '#c9dcec', 0.85, 0.0);
  await shoot('neut2', '#c9dcec', 1.05, 0.0);
  console.log('ok');
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
