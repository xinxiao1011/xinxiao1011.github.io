/* 第 157 轮 b：看 +x 侧那一片「物件台」（工装01/02/03 各自的实景） */
const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'], protocolTimeout: 900000 });
  const pg = await b.newPage(); await pg.setViewport({ width: 1500, height: 900 });
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await new Promise(r => setTimeout(r, 1500));
  const shoot = async (pos, tgt, fov, name, labels) => {
    await pg.evaluate(({ pos, tgt, fov, labels }) => {
      const v = window.__twin, T = window.__THREE, rig = v.deviceRig;
      const W = a => { const p = new T.Vector3(a[0], a[1], a[2]); return rig ? rig.localToWorld(p) : p; };
      v._autoFrame = false; v.controls.enabled = false;
      v.camera.fov = fov; v.camera.updateProjectionMatrix();
      v.camera.position.copy(W(pos)); v.controls.target.copy(W(tgt));
      v.camera.lookAt(v.controls.target); v.controls.update(); v.camera.updateMatrixWorld(true);
      const lb = document.querySelector('.lb-layer'); if (lb) lb.style.display = labels ? '' : 'none';
      v.renderer.render(v.scene, v.camera);
    }, { pos, tgt, fov, labels: !!labels });
    await new Promise(r => setTimeout(r, 450));
    await pg.screenshot({ path: 'tools/qa/_scratch/round157/' + name + '.png' });
  };
  await pg.evaluate(() => { const v = window.__twin; v.resetView && v.resetView(); });
  await shoot([3.6, 3.1, 1.6], [1.55, 1.95, 0.10], 33, 'b1_xtables', false);
  await shoot([1.30, 2.95, 1.10], [1.65, 2.00, 0.10], 34, 'b2_xtables_top', false);
  await shoot([2.55, 2.45, 0.85], [1.55, 2.00, 0.10], 36, 'b3_xtables_iso', false);
  await b.close();
})();
