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
  });
  const cam = async (p, t, f) => pg.evaluate((p, t, f) => {
    const v = window.__twin, T = window.__THREE;
    v._autoFrame = false; v.controls.enabled = false;
    v.camera.up.set(0, 1, 0);
    v.camera.position.set(p[0], p[1], p[2]);
    v.camera.fov = f; v.camera.near = 0.03; v.camera.far = 3000;
    v.camera.updateProjectionMatrix();
    v.controls.target.set(t[0], t[1], t[2]);
    v.camera.lookAt(new T.Vector3(t[0], t[1], t[2]));
    v.camera.updateMatrixWorld(true);
  }, p, t, f);
  await pg.evaluate(() => {
    window.__twin.scene.traverse(o => {
      if (o.isDirectionalLight && o.color.getHex() === 0xffdfb8) { o.position.set(-6, 5.5, -8.5); o.intensity = 0.7; }
    });
  });
  await cam([0, 1.15, -9.6], [0, 1.0, -2.4], 34);
  await new Promise(r => setTimeout(r, 500));
  await pg.screenshot({ path: OUT + 'l_zm.png' });
  await cam([-5.4, 1.25, 6.4], [-0.4, 1.0, 0], 36);
  await new Promise(r => setTimeout(r, 500));
  await pg.screenshot({ path: OUT + 'l_side.png' });
  console.log('ok');
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
