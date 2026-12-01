const puppeteer = require('puppeteer-core');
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
  const out = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE;
    v.controls.enabled = false; v.camera.up.set(0, 1, 0);
    v.camera.position.set(4.6, 11.9, 13.6); v.camera.fov = 34; v.camera.updateProjectionMatrix();
    v.controls.target.set(2.0, 10.5, 7.0);
    v.camera.lookAt(new T.Vector3(2.0, 10.5, 7.0)); v.camera.updateMatrixWorld(true);
    const P = (x, y, z) => { const p = new T.Vector3(x, y, z).project(v.camera);
      return [Math.round((p.x * 0.5 + 0.5) * 1500), Math.round((-p.y * 0.5 + 0.5) * 860)]; };
    return {
      copingTop: P(1.7, 9.26, 8.05), copingBot: P(1.7, 9.20, 8.05),
      beamTop: P(1.7, 9.79, 6.95), beamBot: P(1.7, 9.63, 6.95),
      railB: P(1.7, 9.94, 6.92), railT: P(1.7, 10.96, 6.92),
      letterBot: P(1.7, 9.86, 6.99), letterTop: P(1.7, 11.04, 6.99),
      letterMid: P(1.7, 10.45, 6.99),
    };
  });
  console.log(JSON.stringify(out));
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
