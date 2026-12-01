/* 第 155 轮 d：自动取景拍两条传送带（按 bbox 算距离，避免穿进件里） */
const puppeteer = require('puppeteer-core');

(async () => {
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new',
    args: ['--no-sandbox', '--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'],
    protocolTimeout: 900000,
  });
  const pg = await b.newPage();
  await pg.setViewport({ width: 1600, height: 900 });
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await new Promise(r => setTimeout(r, 1500));

  const shoot = async (node, az, el, fov, name, pad = 1.25) => {
    await pg.evaluate(({ node, az, el, fov, pad }) => {
      const v = window.__twin, T = window.__THREE;
      const o = v.scene.getObjectByName(node);
      const bb = new T.Box3().setFromObject(o);
      const c = bb.getCenter(new T.Vector3()), s = bb.getSize(new T.Vector3());
      const r = 0.5 * Math.hypot(s.x, s.y, s.z);
      const ar = window.innerWidth / window.innerHeight;
      const vf = fov * Math.PI / 180;
      const dist = r * pad / Math.sin(Math.min(vf, 2 * Math.atan(Math.tan(vf / 2) * ar)) / 2);
      const dir = new T.Vector3(Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az));
      v._autoFrame = false; v.controls.enabled = false;
      v.camera.fov = fov; v.camera.updateProjectionMatrix();
      v.camera.position.copy(c).addScaledVector(dir, dist);
      v.controls.target.copy(c);
      v.camera.lookAt(c); v.controls.update();
      v.camera.updateMatrixWorld(true);
      const lb = document.querySelector('.lb-layer');
      if (lb) lb.style.display = 'none';
      v.renderer.render(v.scene, v.camera);
    }, { node, az, el, fov, pad });
    await new Promise(r => setTimeout(r, 400));
    await pg.screenshot({ path: 'tools/qa/_scratch/round155/' + name + '.png' });
  };

  await shoot('工作台_台面04', -Math.PI / 2, 1.45, 40, 'a04_top', 1.05);
  await shoot('工作台_台面04', -2.1, 0.55, 40, 'a04_iso');
  await shoot('工作台_台面04', -0.7, 0.45, 40, 'a04_iso2');
  await shoot('工作台_台面04', -1.2, 0.18, 40, 'a04_side');

  await shoot('工作台_台面09', -Math.PI / 2, 1.45, 40, 'b09_top', 1.05);
  await shoot('工作台_台面09', Math.PI * 0.95, 0.55, 40, 'b09_iso');
  await shoot('工作台_台面09', Math.PI * 0.1, 0.45, 40, 'b09_iso2');
  await shoot('工作台_台面09', 0, 0.12, 40, 'b09_side');

  await b.close();
})();
