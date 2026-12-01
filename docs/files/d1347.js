/* 第146轮诊断2：分组隐藏，定位"横条"归属 */
const puppeteer = require('puppeteer-core');
const OUT = 'tools/qa/_scratch/round146/';
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox', '--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'], protocolTimeout: 900000 });
  const pg = await b.newPage(); await pg.setViewport({ width: 1500, height: 860 });
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 240000 });
  await new Promise(r => setTimeout(r, 2500));
  await pg.evaluate(() => {
    document.querySelectorAll('.topbar,.panel,.toolbar,.hud,.card-info,.vp,.lb-layer').forEach(e => e.style.display = 'none');
    const s = document.getElementById('stage'); s.style.gridColumn = '1 / -1'; s.style.gridRow = '1 / -1';
    document.getElementById('app').style.gridTemplateColumns = '1fr';
    window.dispatchEvent(new Event('resize'));
    window.__twin.building.state.cutaway = false;
  });
  await new Promise(r => setTimeout(r, 900));
  const cam = () => pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE;
    v.controls.enabled = false; v.camera.up.set(0, 1, 0);
    v.camera.position.set(4.6, 11.9, 13.6); v.camera.fov = 34; v.camera.updateProjectionMatrix();
    v.controls.target.set(2.0, 10.5, 7.0);
    v.camera.lookAt(new T.Vector3(2.0, 10.5, 7.0)); v.camera.updateMatrixWorld(true);
  });
  await cam(); await new Promise(r => setTimeout(r, 400));
  await pg.screenshot({ path: OUT + 'x0_all.png' });

  await pg.evaluate(() => { for (const m of window.__twin.building.sign.letters) m.visible = false; });
  await cam(); await new Promise(r => setTimeout(r, 350));
  await pg.screenshot({ path: OUT + 'x1_notext.png' });

  await pg.evaluate(() => { for (const m of window.__twin.building.sign.letters) m.visible = true; window.__twin.building.groups.GZP.g.visible = false; });
  await cam(); await new Promise(r => setTimeout(r, 350));
  await pg.screenshot({ path: OUT + 'x2_nofront.png' });

  await pg.evaluate(() => { window.__twin.building.groups.GZP.g.visible = true; window.__twin.building.groups.GRF.g.visible = false; });
  await cam(); await new Promise(r => setTimeout(r, 350));
  await pg.screenshot({ path: OUT + 'x3_noroof.png' });
  console.log('ok');
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
