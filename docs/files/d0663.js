const puppeteer = require('puppeteer-core'), path = require('path');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1000, height: 800 });
  const errs = []; pg.on('pageerror', e => errs.push(String(e).slice(0, 140)));
  await pg.goto('http://127.0.0.1:8123/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 700));
  await pg.evaluate(() => {
    const v = window.__twin;
    v.setAutoRotate(false); v.toggleLabels(false);
    document.querySelectorAll('.hud,.toolbar,#card-info,.lb-layer,.panel,.topbar,.panel--left,.panel--right,.statusbar').forEach(e => e.style.visibility = 'hidden');
    const st = v.stage; st.style.position='fixed'; st.style.left='0'; st.style.top='0';
    st.style.width=window.innerWidth+'px'; st.style.height=window.innerHeight+'px'; st.style.zIndex='99999';
    v.camera.position.set(1.6, 3.6, 3.4); v.controls.target.set(-0.5, 2.5, 0.35); v.controls.update();
  });
  await pg.evaluate(() => window.__twin.flowAction.trigger());
  const marks = [2500, 5000, 8000, 11000, 14000];
  let t = 0;
  for (const m of marks) {
    await new Promise(r => setTimeout(r, m - t)); t = m;
    const st = await pg.evaluate(() => { const f = window.__twin.flowAction; return { seg: f.seg, grip: f.toolGrip, tool: !!f.tool && f.tool.parent === window.__twin.scene, held: !!f.heldBox8 }; });
    await pg.screenshot({ path: path.join(ROOT, `_checks/flow99_${m}.png`), clip: { x: 0, y: 0, width: 1000, height: 800 } });
    console.log(m + 'ms', JSON.stringify(st));
  }
  console.log('errors', errs.length ? errs : 'none');
  await b.close();
})();
