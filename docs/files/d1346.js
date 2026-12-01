/* 第146轮诊断：射线找出"横穿字面的亮条"是什么 */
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
  await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE;
    v.controls.enabled = false; v.camera.up.set(0, 1, 0);
    v.camera.position.set(4.6, 11.9, 13.6); v.camera.fov = 34; v.camera.updateProjectionMatrix();
    v.camera.lookAt(new T.Vector3(2.0, 10.5, 7.0)); v.camera.updateMatrixWorld(true);
    v.controls.target.set(2.0, 10.5, 7.0);
  });
  await new Promise(r => setTimeout(r, 400));
  const out = await pg.evaluate(() => {
    const T = window.__THREE, v = window.__twin;
    for (const m of v.building.sign.letters) m.visible = false;
    const rc = new T.Raycaster();
    const cam = v.camera; cam.updateMatrixWorld(true);
    const camPos = cam.position.toArray().map(n=>+n.toFixed(2));
    rc.params.Points.threshold = 0.05;
    const res = [];
    const pts = []; for (let py = 380; py <= 540; py += 8) pts.push([700, py]);
    for (const [px, py] of pts) {
      const ndc = new T.Vector2((px / 1500) * 2 - 1, -((py / 860) * 2 - 1));
      rc.setFromCamera(ndc, v.camera);
      const hits = rc.intersectObjects(v.scene.children, true).slice(0, 4).map(h => ({
        n: h.object.name || h.object.type, d: +h.distance.toFixed(2),
        p: h.point.toArray().map(n => +n.toFixed(2)),
      }));
      res.push({ px, py, first: hits[0] || null, hits: hits.slice(0, 3) });
    }
    return res;
  });
  console.log(JSON.stringify(out, null, 1));
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
