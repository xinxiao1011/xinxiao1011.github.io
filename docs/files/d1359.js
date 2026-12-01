const puppeteer = require('puppeteer-core');
const OUT = 'tools/qa/_scratch/round148/';
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'], protocolTimeout: 900000 });
  const pg = await b.newPage(); await pg.setViewport({ width: 1600, height: 900 });
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await new Promise(r => setTimeout(r, 3000));
  await pg.screenshot({ path: OUT + 'e_default.png' });
  await pg.evaluate(() => {
    document.querySelectorAll('.topbar,.panel,.toolbar,.hud,.card-info,.vp,.lb-layer').forEach(e => e.style.display = 'none');
    const s = document.getElementById('stage'); s.style.gridColumn = '1 / -1'; s.style.gridRow = '1 / -1';
    document.getElementById('app').style.gridTemplateColumns = '1fr';
    window.dispatchEvent(new Event('resize'));
  });
  const cam = async (p, t, f, name) => {
    await pg.evaluate((p, t, f) => {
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
    await new Promise(r => setTimeout(r, 500));
    await pg.screenshot({ path: OUT + name + '.png' });
  };
  await cam([5.4, 1.15, 0.2], [1.3, 0.95, -1.4], 36, 'e_drawer');
  await cam([3.9, 1.05, 5.1], [0.6, 0.95, 1.9], 34, 'e_corner');
  console.log('ok');
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
