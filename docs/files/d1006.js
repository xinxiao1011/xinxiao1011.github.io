const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 900 });
  await pg.goto('http://127.0.0.1:8137/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 800));
  await pg.evaluate(() => {
    const v = window.__twin;
    v.camera.position.set(0.3004, 3.00, -1.10);
    v.controls.target.set(0.3004, 2.17, -1.2356);
    v.camera.updateMatrixWorld(true); v.camera.updateProjectionMatrix(); v.controls.update();
    v.scene.updateMatrixWorld(true);
  });
  await new Promise(r => setTimeout(r, 300));
  await pg.screenshot({ path: 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin/_checks/ab_plain.png' });
  const info = await pg.evaluate(async () => {
    const THREE = await import('/lib/three.module.min.js');
    const v = window.__twin;
    for (const m of v.cassetteBox) m.material = new THREE.MeshStandardMaterial({ color: 0xff2020, roughness: 0.5, metalness: 0.05 });
    v.renderer.render(v.scene, v.camera);
    const p = new THREE.Vector3(0.3004, 2.24, -1.2356).project(v.camera);
    const r = v.renderer.domElement.getBoundingClientRect();
    return { px: Math.round(r.left + (p.x + 1) / 2 * r.width), py: Math.round(r.top + (1 - p.y) / 2 * r.height),
      rect: [r.left, r.top, r.width, r.height].map(Math.round),
      pts: [0.3004, -0.0802, 0.1107].map(x => {
        const q = new THREE.Vector3(x, 2.19, -1.2356).project(v.camera);
        return { x, px: Math.round(r.left + (q.x + 1) / 2 * r.width), py: Math.round(r.top + (1 - q.y) / 2 * r.height) };
      }) };
  });
  await new Promise(r => setTimeout(r, 300));
  await pg.screenshot({ path: 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin/_checks/ab_red.png' });
  console.log(JSON.stringify(info));
  await b.close();
})();
