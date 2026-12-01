const puppeteer = require('puppeteer-core'), path = require('path');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1100, height: 900 });
  pg.on('pageerror', e => console.log('ERR>', e.message));
  await pg.goto('http://127.0.0.1:8123/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 700));
  // 1) 默认全景
  await pg.screenshot({ path: path.join(ROOT, '_checks/arm99_all.png') });
  // 2) 只看手臂 + 待机姿态特写（保留其它物体做参照会更真实，所以只隐藏面板）
  await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE;
    v.setAnimationPlaying(false); v.setAutoRotate(false); v.toggleLabels(false);
    document.querySelectorAll('.hud,.toolbar,#card-info,.lb-layer,.panel,.topbar,.panel--left,.panel--right,.statusbar').forEach(e => e.style.visibility = 'hidden');
    const st = v.stage; st.style.position='fixed'; st.style.left='0'; st.style.top='0';
    st.style.width=window.innerWidth+'px'; st.style.height=window.innerHeight+'px'; st.style.zIndex='99999';
    const bb = new T.Box3();
    for (const n of ['IRB_BASE','IRB_J1','IRB_J2_ARM','IRB_J3_FORE','IRB_J4_WRIST','IRB_J6_FLANGE']) {
      const o = v.root.getObjectByName(n); if (o) bb.expandByObject(o);
    }
    const c = bb.getCenter(new T.Vector3()), sz = bb.getSize(new T.Vector3());
    const d = Math.max(sz.x, sz.y, sz.z) / (2*Math.tan(v.camera.fov*Math.PI/360)) * 1.25;
    v.camera.position.set(c.x + d*0.62, c.y + d*0.10, c.z + d*0.78);
    v.controls.target.copy(c); v.controls.update(); v.renderer.render(v.scene, v.camera);
    return { j2: v.root.getObjectByName('RIG_J2').rotation.x.toFixed(3), j5: v.root.getObjectByName('RIG_J5').rotation.x.toFixed(3) };
  });
  await new Promise(r => setTimeout(r, 500));
  await pg.screenshot({ path: path.join(ROOT, '_checks/arm99_rest.png'), clip: { x: 0, y: 0, width: 1100, height: 900 } });
  // 3) 侧面
  await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE;
    const bb = new T.Box3();
    for (const n of ['IRB_BASE','IRB_J1','IRB_J2_ARM','IRB_J3_FORE','IRB_J4_WRIST','IRB_J6_FLANGE']) {
      const o = v.root.getObjectByName(n); if (o) bb.expandByObject(o);
    }
    const c = bb.getCenter(new T.Vector3()), sz = bb.getSize(new T.Vector3());
    const d = Math.max(sz.x, sz.y, sz.z) / (2*Math.tan(v.camera.fov*Math.PI/360)) * 1.2;
    v.camera.position.set(c.x + d, c.y, c.z + 0.001);
    v.controls.target.copy(c); v.controls.update(); v.renderer.render(v.scene, v.camera);
  });
  await new Promise(r => setTimeout(r, 400));
  await pg.screenshot({ path: path.join(ROOT, '_checks/arm99_side.png'), clip: { x: 0, y: 0, width: 1100, height: 900 } });
  console.log('ok');
  await b.close();
})();
