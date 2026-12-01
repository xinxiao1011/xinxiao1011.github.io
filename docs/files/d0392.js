const puppeteer = require('puppeteer-core'), path = require('path');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 820, height: 940 });
  await pg.goto('http://127.0.0.1:8123/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 600));
  await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE;
    v.setAnimationPlaying(false); v.setAutoRotate(false); v.toggleLabels(false);
    for (const n of ['RIG_J1','RIG_J2','RIG_J3','RIG_J4','RIG_J5','RIG_J6']) { const o=v.root.getObjectByName(n); if(o) o.rotation.set(0,0,0); }
    v.scene.updateMatrixWorld(true);
    v.scene.traverse(o => { if (o.isMesh && !/^IRB_/.test(o.name||'')) o.visible = false; });
    v.grid.visible = false;
    document.querySelectorAll('.hud,.toolbar,#card-info,.lb-layer,.panel,.topbar,.panel--left,.panel--right,.statusbar').forEach(e => e.style.visibility='hidden');
    const st = v.stage; st.style.position='fixed'; st.style.left='0'; st.style.top='0';
    st.style.width=window.innerWidth+'px'; st.style.height=window.innerHeight+'px'; st.style.zIndex='99999';
    const bb = new T.Box3(); v.scene.traverse(o => { if (o.isMesh && o.visible && /^IRB_/.test(o.name||'')) bb.expandByObject(o); });
    const c = bb.getCenter(new T.Vector3()), sz = bb.getSize(new T.Vector3());
    const d = Math.max(sz.x, sz.y, sz.z) / (2*Math.tan(v.camera.fov*Math.PI/360)) * 1.15;
    v.camera.position.set(c.x + d*0.75, c.y + d*0.12, c.z + d*0.75);
    v.controls.target.copy(c); v.controls.update(); v.renderer.render(v.scene, v.camera);
  });
  // A：2048 + normalBias 0.01
  await pg.evaluate(() => {
    const v = window.__twin;
    v.scene.traverse(o => {
      if (o.isDirectionalLight && o.castShadow) {
        o.shadow.mapSize.set(2048, 2048);
        o.shadow.normalBias = 0.01;
        if (o.shadow.map) { o.shadow.map.dispose(); o.shadow.map = null; }
      }
    });
    v.scene.traverse(o => { if (o.isMesh) o.material.needsUpdate = true; });
  });
  await new Promise(r => setTimeout(r, 800));
  await pg.screenshot({ path: path.join(ROOT, '_checks/diag_3_2048nb.png'), clip: { x: 0, y: 0, width: 820, height: 940 } });
  // B：2048 + normalBias 0.02
  await pg.evaluate(() => {
    const v = window.__twin;
    v.scene.traverse(o => { if (o.isDirectionalLight && o.castShadow) { o.shadow.normalBias = 0.025; if (o.shadow.map) { o.shadow.map.dispose(); o.shadow.map = null; } } });
  });
  await new Promise(r => setTimeout(r, 800));
  await pg.screenshot({ path: path.join(ROOT, '_checks/diag_4_2048nb25.png'), clip: { x: 0, y: 0, width: 820, height: 940 } });
  console.log('ok');
  await b.close();
})();
