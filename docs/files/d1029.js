// 把盒子临时染红 + 输出其屏幕像素坐标，用于确认它到底落在哪
const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1400, height: 950 });
  await pg.goto('http://127.0.0.1:8137/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 700));
  const out = await pg.evaluate(async () => {
    const THREE = await import('/lib/three.module.min.js');
    const v = window.__twin;
    v.camera.position.set(0.3004, 3.00, -1.10);
    v.controls.target.set(0.3004, 2.17, -1.2356);
    v.camera.updateMatrixWorld(true);
    v.camera.updateProjectionMatrix();
    v.controls.update();
    v.scene.updateMatrixWorld(true);
    // 染红
    for (const m of (v.cassetteBox || [])) {
      m.material = new THREE.MeshStandardMaterial({ color: 0xff2020, roughness: 0.5, metalness: 0.1 });
    }
    v.renderer.render(v.scene, v.camera);
    const p = new THREE.Vector3(0.3004, 2.24, -1.2356).project(v.camera);
    const r = v.renderer.domElement.getBoundingClientRect();
    return {
      ndc: [p.x, p.y, p.z].map(x => +x.toFixed(3)),
      px: Math.round(r.left + (p.x + 1) / 2 * r.width),
      py: Math.round(r.top + (1 - p.y) / 2 * r.height),
      rect: [r.left, r.top, r.width, r.height].map(Math.round),
      box: (v.cassetteBox || []).map(m => m.name),
    };
  });
  console.log(JSON.stringify(out));
  await new Promise(r => setTimeout(r, 300));
  await pg.screenshot({ path: 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin/_checks/box_red3.png' });
  await b.close();
})();
