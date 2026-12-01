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
    v.camera.position.set(-5.4, 1.25, 6.4);
    v.camera.fov = 36; v.camera.near = 0.03; v.camera.far = 3000;
    v.camera.updateProjectionMatrix();
    v.controls.target.set(-0.4, 1.0, 0);
    v.camera.lookAt(new T.Vector3(-0.4, 1.0, 0));
    v.camera.updateMatrixWorld(true);
  });
  const shoot = async (name, emi, fill) => {
    await pg.evaluate((emi, fill) => {
      const v = window.__twin, T = window.__THREE;
      v.scene.traverse(o => {
        if (o.isDirectionalLight && o.color.getHex() === 0xffdfb8) o.intensity = fill;
        if (o.isMesh && o.material && o.material.name === '新_柜体白') {
          o.material.emissive.set(emi);
        }
      });
    }, emi, fill);
    await new Promise(r => setTimeout(r, 450));
    await pg.screenshot({ path: OUT + 'i_' + name + '.png' });
  };
  await shoot('a_fill', '#0e0d0b', 0.55);
  await shoot('b_emiss', '#4a453d', 0.0);
  await shoot('c_emiss2', '#38342e', 0.0);
  console.log('ok');
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
