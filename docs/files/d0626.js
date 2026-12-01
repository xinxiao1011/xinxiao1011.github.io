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
    v.scene.traverse(o => { if (o.isMesh && !/^IRB_/.test(o.name||'')) o.visible = false; });
    v.grid.visible = false;
    // 肘部 + 腕部 特写
    v.camera.position.set(0.15, 3.95, 1.55); v.controls.target.set(-0.42, 3.72, 0.35); v.controls.update();
    v.renderer.render(v.scene, v.camera);
  });
  await new Promise(r => setTimeout(r, 400));
  await pg.screenshot({ path: path.join(ROOT, '_checks/elbow_zoom.png'), clip: { x: 0, y: 0, width: 900, height: 760 } });
  await pg.evaluate(() => { const v = window.__twin; v.renderer.shadowMap.enabled = false; v.scene.traverse(o => { if (o.isMesh) o.material.needsUpdate = true; }); });
  await new Promise(r => setTimeout(r, 500));
  await pg.screenshot({ path: path.join(ROOT, '_checks/elbow_zoom_ns.png'), clip: { x: 0, y: 0, width: 900, height: 760 } });
  console.log('ok');
  await b.close();
})();
