/* 第 154 轮 · 滑桥上白后的拍摄 */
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
  await new Promise(r => setTimeout(r, 1800));

  const info = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE;
    const out = {};
    for (const n of ['工作台_工装53', '工作台_工装54']) {
      const m = v.scene.getObjectByName(n);
      const mat = m.material;
      const bb = new T.Box3().setFromObject(m); const c = bb.getCenter(new T.Vector3());
      out[n] = {
        visible: m.visible, mat: mat.name, color: '#' + mat.color.getHexString(),
        rough: +mat.roughness.toFixed(2), metal: +mat.metalness.toFixed(2),
        cc: mat.clearcoat, noBatch: !!m.userData.noBatch,
        center: [+c.x.toFixed(3), +c.y.toFixed(3), +c.z.toFixed(3)],
      };
    }
    out.calls = v.renderer.info.render.calls;
    out.tris = v.renderer.info.render.triangles;
    return out;
  });
  console.log(JSON.stringify(info, null, 1));

  const shoot = async (pos, tgt, fov, name) => {
    await pg.evaluate(({ pos, tgt, fov }) => {
      const v = window.__twin, T = window.__THREE;
      v._autoFrame = false; v.controls.enabled = false;
      v.camera.fov = fov; v.camera.updateProjectionMatrix();
      v.camera.position.set(pos[0], pos[1], pos[2]);
      v.controls.target.set(tgt[0], tgt[1], tgt[2]);
      v.camera.lookAt(v.controls.target); v.controls.update();
      v.camera.updateMatrixWorld(true);
      v.renderer.render(v.scene, v.camera);
    }, { pos, tgt, fov });
    await new Promise(r => setTimeout(r, 420));
    await pg.screenshot({ path: 'tools/qa/_scratch/round154/' + name + '.png' });
  };

  // 默认页（两栏收起）
  await pg.evaluate(() => { window.__twin.resetView && window.__twin.resetView(); });
  await new Promise(r => setTimeout(r, 900));
  await pg.screenshot({ path: 'tools/qa/_scratch/round154/b0_default.png' });

  // 滑桥局部：中心取两片之间
  const C = [1.27, 1.87, 0.667];
  // 1) 从台内侧（+x）正视板面 —— 用户截图的角度
  await shoot([C[0] + 1.55, C[1] + 0.62, C[2] + 0.30], C, 32, 'b1_in_45');
  await shoot([C[0] + 1.15, C[1] + 0.10, C[2] + 0.02], C, 34, 'b2_in_low');
  // 2) 从台外侧（−x）看另一面
  await shoot([C[0] - 1.50, C[1] + 0.55, C[2] + 0.25], C, 32, 'b3_out_45');
  // 3) 近景看表面质感与横槽
  await shoot([C[0] + 0.92, C[1] + 0.20, C[2] + 0.10], [1.27, 1.90, 0.667], 40, 'b4_close');
  // 4) 上方俯视：看两片并排关系
  await shoot([C[0] + 0.95, C[1] + 1.05, C[2] + 0.55], C, 34, 'b5_top');
  // 5) 略远：滑桥与成品桥同框，比较白色一致性
  await shoot([1.0, 2.55, 2.35], [-0.35, 1.85, 0.05], 40, 'b6_pair');

  await b.close();
})();
