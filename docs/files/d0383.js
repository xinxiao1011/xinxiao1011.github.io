const puppeteer = require('puppeteer-core'), path = require('path'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const CAM = { p: [3.05, 4.05, 4.35], t: [-0.45, 2.55, 0.05] };
async function shot(tag) {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1000, height: 900 });
  const errs = []; pg.on('pageerror', e => errs.push(String(e).slice(0, 100)));
  await pg.goto('http://127.0.0.1:8123/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 700));
  const info = await pg.evaluate((CAM) => {
    const v = window.__twin, T = window.__THREE;
    v.setAnimationPlaying(false); v.setAutoRotate(false); v.toggleLabels(false);
    document.querySelectorAll('.hud,.toolbar,#card-info,.lb-layer,.panel,.topbar,.panel--left,.panel--right,.statusbar').forEach(e => e.style.visibility = 'hidden');
    const st = v.stage; st.style.position='fixed'; st.style.left='0'; st.style.top='0';
    st.style.width=window.innerWidth+'px'; st.style.height=window.innerHeight+'px'; st.style.zIndex='99999';
    v.camera.position.set(...CAM.p);
    v.controls.target.set(...CAM.t); v.controls.update();
    v.renderer.render(v.scene, v.camera);
    const bb = new T.Box3();
    for (const n of ['IRB_BASE','IRB_J1','IRB_J2_ARM','IRB_J3_FORE','IRB_J4_WRIST','IRB_J6_FLANGE']) {
      const o = v.root.getObjectByName(n); if (o && o.visible) bb.expandByObject(o);
    }
    return { armMin: bb.min.toArray().map(x => +x.toFixed(2)), armMax: bb.max.toArray().map(x => +x.toFixed(2)), parts: v.armParts.length };
  }, CAM);
  await new Promise(r => setTimeout(r, 500));
  await pg.screenshot({ path: path.join(ROOT, `_checks/cmp_${tag}.png`), clip: { x: 0, y: 0, width: 1000, height: 900 } });
  console.log(tag, JSON.stringify(info), 'errors', errs.length ? errs : 'none');
  await b.close();
}
(async () => {
  await shot('new');
  fs.renameSync(path.join(ROOT, 'models/abb_arm.glb'), path.join(ROOT, 'models/_abb_arm.hidden'));
  try { await shot('old'); } finally { fs.renameSync(path.join(ROOT, 'models/_abb_arm.hidden'), path.join(ROOT, 'models/abb_arm.glb')); }
})();
