/* 第 155 轮 u：点带面 → 是否仍选中 工作台_台面04/09（黑胶带不挡拾取） */
const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'], protocolTimeout: 900000 });
  const pg = await b.newPage(); await pg.setViewport({ width: 1400, height: 800 });
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await new Promise(r => setTimeout(r, 1200));

  const setCam = async (pos, tgt, fov) => {
    await pg.evaluate(({ pos, tgt, fov }) => {
      const v = window.__twin, T = window.__THREE, rig = v.deviceRig;
      const W = a => { const p = new T.Vector3(a[0], a[1], a[2]); return rig ? rig.localToWorld(p) : p; };
      const P = W(pos), Q = W(tgt);
      v._autoFrame = false; v.controls.enabled = false;
      v.camera.fov = fov; v.camera.updateProjectionMatrix();
      v.camera.position.copy(P); v.controls.target.copy(Q);
      v.camera.lookAt(Q); v.controls.update(); v.camera.updateMatrixWorld(true);
      v.renderer.render(v.scene, v.camera);
    }, { pos, tgt, fov });
    await new Promise(r => setTimeout(r, 500));
  };
  const clickAt = async (dev) => {
    const pt = await pg.evaluate((dev) => {
      const v = window.__twin, T = window.__THREE, rig = v.deviceRig;
      const p = new T.Vector3(dev[0], dev[1], dev[2]);
      if (rig) rig.localToWorld(p);
      p.project(v.camera);
      return { x: (p.x + 1) / 2 * window.innerWidth, y: (1 - p.y) / 2 * window.innerHeight };
    }, dev);
    await pg.mouse.click(pt.x, pt.y);
    await new Promise(r => setTimeout(r, 350));
    const sel = await pg.evaluate(() => {
      const s = window.__twin.selected;
      return s ? { name: s.name, cn: s.userData && s.userData.cn, mat: s.material && s.material.name } : null;
    });
    return { pt, sel };
  };

  await setCam([0.914, 2.55, 0.25], [0.914, 2.00, 0.85], 38);
  console.log('带面点击(04):', JSON.stringify(await clickAt([0.914, 2.012, 0.90])));
  await setCam([-0.40, 2.50, 1.55], [-0.40, 2.01, 2.18], 34);
  console.log('带面点击(09):', JSON.stringify(await clickAt([-0.40, 2.013, 2.18])));
  await b.close();
})();
