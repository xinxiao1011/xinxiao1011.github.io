const puppeteer = require('puppeteer-core'), path = require('path');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 760 });
  await pg.goto('http://127.0.0.1:8123/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 600));
  await pg.evaluate(() => {
    const v = window.__twin;
    v.setAnimationPlaying(false); v.setAutoRotate(false); v.toggleLabels(false);
    document.querySelectorAll('.hud,.toolbar,#card-info,.lb-layer,.panel,.topbar,.panel--left,.panel--right,.statusbar').forEach(e => e.style.visibility = 'hidden');
    const st = v.stage; st.style.position='fixed'; st.style.left='0'; st.style.top='0';
    st.style.width=window.innerWidth+'px'; st.style.height=window.innerHeight+'px'; st.style.zIndex='99999';
  });
  const views = [
    ['j1_top', [-0.42, 6.4, -0.30], [-0.42, 2.3, -0.36]],
    ['j1_side', [1.9, 2.3, -0.36], [-0.42, 2.3, -0.36]],
    ['j1_back', [-0.42, 2.4, -2.6], [-0.42, 2.4, -0.36]],
  ];
  for (const [tag, cam, tgt] of views) {
    await pg.evaluate((cam, tgt) => {
      const v = window.__twin;
      v.camera.position.set(...cam); v.controls.target.set(...tgt); v.controls.update();
      v.renderer.render(v.scene, v.camera);
    }, cam, tgt);
    await new Promise(r => setTimeout(r, 400));
    await pg.screenshot({ path: path.join(ROOT, `_checks/${tag}.png`), clip: { x: 0, y: 0, width: 900, height: 760 } });
    console.log('shot', tag);
  }
  await b.close();
})();
