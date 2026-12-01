/* 第 155 轮 e：单独显示两条传送带（其余全部隐藏），看清带面轮廓 */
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
  await new Promise(r => setTimeout(r, 1200));

  const solo = async (node, az, el, fov, name) => {
    await pg.evaluate(({ node, az, el, fov }) => {
      const v = window.__twin, T = window.__THREE;
      const keep = v.scene.getObjectByName(node);
      if (!v._hid) v._hid = [];
      v._hid.forEach(o => o.visible = true); v._hid = [];
      v.scene.traverse(o => {
        if (o.isMesh && o !== keep && o.visible) { o.visible = false; v._hid.push(o); }
      });
      const bb = new T.Box3().setFromObject(keep);
      const c = bb.getCenter(new T.Vector3()), s = bb.getSize(new T.Vector3());
      const r = 0.5 * Math.hypot(s.x, s.y, s.z);
      const ar = window.innerWidth / window.innerHeight, vf = fov * Math.PI / 180;
      const dist = r * 1.12 / Math.sin(Math.min(vf, 2 * Math.atan(Math.tan(vf / 2) * ar)) / 2);
      const dir = new T.Vector3(Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az));
      v._autoFrame = false; v.controls.enabled = false;
      v.camera.fov = fov; v.camera.updateProjectionMatrix();
      v.camera.position.copy(c).addScaledVector(dir, dist);
      v.controls.target.copy(c); v.camera.lookAt(c); v.controls.update();
      v.camera.updateMatrixWorld(true);
      const lb = document.querySelector('.lb-layer'); if (lb) lb.style.display = 'none';
      v.renderer.render(v.scene, v.camera);
    }, { node, az, el, fov });
    await new Promise(r => setTimeout(r, 400));
    await pg.screenshot({ path: 'tools/qa/_scratch/round155/' + name + '.png' });
  };

  await solo('工作台_台面04', -Math.PI / 2, 1.5, 38, 'z04_top');
  await solo('工作台_台面04', -2.2, 0.5, 38, 'z04_iso');
  await solo('工作台_台面09', -Math.PI / 2, 1.5, 38, 'z09_top');
  await solo('工作台_台面09', 2.6, 0.45, 38, 'z09_iso');
  await b.close();
})();
