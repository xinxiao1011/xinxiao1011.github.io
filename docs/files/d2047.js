const puppeteer = require('puppeteer-core'), path = require('path');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1000, height: 800 });
  await pg.goto('http://127.0.0.1:8123/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 600));
  const jobs = [
    { n: 'wrist_rest', cam: [0.9, 3.35, 2.0], t: [-0.42, 3.72, 0.62] },
    { n: 'wrist_rest2', cam: [-1.8, 3.2, 2.1], t: [-0.42, 3.72, 0.62] },
    { n: 'wrist_j5_0', cam: [0.9, 3.35, 2.0], t: [-0.42, 3.72, 0.62], j5: 0 },
  ];
  for (const j of jobs) {
    await pg.evaluate((cfg) => {
      const v = window.__twin;
      v.setAnimationPlaying(false); v.setAutoRotate(false); v.toggleLabels(false);
      document.querySelectorAll('.hud,.toolbar,#card-info,.lb-layer,.panel,.topbar,.panel--left,.panel--right,.statusbar').forEach(e => e.style.visibility = 'hidden');
      const st = v.stage; st.style.position='fixed'; st.style.left='0'; st.style.top='0';
      st.style.width=window.innerWidth+'px'; st.style.height=window.innerHeight+'px'; st.style.zIndex='99999';
      if (cfg.j5 !== undefined) { v.flowAction.setPose({ j1: 0.2098, j2: 0, j3: 0, j5: cfg.j5 }); }
      v.camera.position.set(...cfg.cam); v.controls.target.set(...cfg.t); v.controls.update();
      v.renderer.render(v.scene, v.camera);
    }, j);
    await new Promise(r => setTimeout(r, 450));
    await pg.screenshot({ path: path.join(ROOT, `_checks/${j.n}.png`), clip: { x: 0, y: 0, width: 1000, height: 800 } });
    console.log('shot', j.n);
  }
  await b.close();
})();
