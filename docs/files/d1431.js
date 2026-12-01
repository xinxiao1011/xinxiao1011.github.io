/* 第 156 轮 d：把 工装142 / 143 临时显形并染亮色，看清它们到底是什么形状（只在运行期，不改文件） */
const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'], protocolTimeout: 900000 });
  const pg = await b.newPage(); await pg.setViewport({ width: 1400, height: 850 });
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await new Promise(r => setTimeout(r, 1200));
  const info = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE;
    const out = {};
    [['工作台_工装142', 0xff00ff], ['工作台_工装143', 0x00ffcc]].forEach(([n, c]) => {
      const o = v.scene.getObjectByName(n);
      if (!o) { out[n] = 'missing'; return; }
      o.visible = true;
      o.material = new T.MeshBasicMaterial({ color: c });
      out[n] = { visible: o.visible, tris: o.geometry.index ? o.geometry.index.count / 3 : 0 };
    });
    return out;
  });
  console.log(JSON.stringify(info));
  const shoot = async (pos, tgt, fov, name) => {
    await pg.evaluate(({ pos, tgt, fov }) => {
      const v = window.__twin, T = window.__THREE, rig = v.deviceRig;
      const W = a => { const p = new T.Vector3(a[0], a[1], a[2]); return rig ? rig.localToWorld(p) : p; };
      v._autoFrame = false; v.controls.enabled = false;
      v.camera.fov = fov; v.camera.updateProjectionMatrix();
      v.camera.position.copy(W(pos)); v.controls.target.copy(W(tgt));
      v.camera.lookAt(v.controls.target); v.controls.update(); v.camera.updateMatrixWorld(true);
      const lb = document.querySelector('.lb-layer'); if (lb) lb.style.display = 'none';
      v.renderer.render(v.scene, v.camera);
    }, { pos, tgt, fov });
    await new Promise(r => setTimeout(r, 400));
    await pg.screenshot({ path: 'tools/qa/_scratch/round156/' + name + '.png' });
  };
  await shoot([0.95, 2.60, -1.72], [0.11, 2.10, -1.236], 34, 'd1_marked_iso');
  await shoot([0.11, 2.62, -0.95], [0.11, 2.15, -1.236], 30, 'd2_marked_top');
  await b.close();
})();
