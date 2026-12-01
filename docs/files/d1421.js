/* 第 155 轮 v：成品图（默认视角 / 中景 / 两处带面特写） */
const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'], protocolTimeout: 900000 });
  const pg = await b.newPage(); await pg.setViewport({ width: 1600, height: 900 });
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await new Promise(r => setTimeout(r, 1600));

  const shotNow = async (name) => { await new Promise(r => setTimeout(r, 450)); await pg.screenshot({ path: 'tools/qa/_scratch/round155/' + name + '.png' }); };
  const shoot = async (pos, tgt, fov, name, labels) => {
    await pg.evaluate(({ pos, tgt, fov, labels }) => {
      const v = window.__twin, T = window.__THREE, rig = v.deviceRig;
      const W = a => { const p = new T.Vector3(a[0], a[1], a[2]); return rig ? rig.localToWorld(p) : p; };
      const P = W(pos), Q = W(tgt);
      v._autoFrame = false; v.controls.enabled = false;
      v.camera.fov = fov; v.camera.updateProjectionMatrix();
      v.camera.position.copy(P); v.controls.target.copy(Q);
      v.camera.lookAt(Q); v.controls.update(); v.camera.updateMatrixWorld(true);
      const lb = document.querySelector('.lb-layer'); if (lb) lb.style.display = labels ? '' : 'none';
      v.renderer.render(v.scene, v.camera);
    }, { pos, tgt, fov, labels: !!labels });
    await shotNow(name);
  };

  // 默认视角
  await pg.evaluate(() => { const v = window.__twin; v.resetView && v.resetView(); });
  await shotNow('v_default');

  // 中景
  await pg.evaluate(() => { const v = window.__twin; v.overviewView && v.overviewView(true); });
  await shotNow('v_mid');

  // 带面 04 特写（带标签）
  await shoot([0.62, 2.42, 0.10], [0.914, 2.00, 0.78], 40, 'v_04_labels', true);
  await shoot([0.914, 2.46, 0.30], [0.914, 2.00, 0.90], 38, 'v_04_clean', false);
  // 带面 09 特写
  await shoot([-0.05, 2.40, 1.72], [-0.40, 2.00, 2.18], 40, 'v_09_labels', true);
  await shoot([-0.95, 2.42, 1.70], [-0.42, 2.00, 2.20], 40, 'v_09_clean', false);
  await b.close();
})();
