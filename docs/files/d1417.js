/* 第 155 轮 r：跑到流程九/十，看盒子落到「传送带二」黑胶带上的贴合情况 */
const puppeteer = require('puppeteer-core');

(async () => {
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new',
    args: ['--no-sandbox', '--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'],
    protocolTimeout: 900000,
  });
  const pg = await b.newPage();
  await pg.setViewport({ width: 1400, height: 800 });
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await new Promise(r => setTimeout(r, 1200));

  const st = await pg.evaluate(() => {
    const v = window.__twin, a = v.flowAction;
    a.trigger();
    let g = 0;
    while (a.active && a.stage < 9 && g < 60000) { a.update(1 / 60); g++; }
    // 再推 2 秒，让盒子坐上带面
    for (let i = 0; i < 140; i++) a.update(1 / 60);
    return { stage: a.stage, seg: a.seg, active: a.active, frames: g };
  });
  console.log('state', JSON.stringify(st));

  const meas = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE;
    const out = [];
    v.scene.traverse(o => {
      if (o.isMesh && o.visible && /盒/.test(o.name || '')) {
        const bb = new T.Box3().setFromObject(o);
        out.push([o.name, +bb.min.y.toFixed(4), +bb.max.y.toFixed(4), +bb.getCenter(new T.Vector3()).x.toFixed(3), +bb.getCenter(new T.Vector3()).z.toFixed(3)]);
      }
    });
    return out.slice(-8);
  });
  console.log('boxes', JSON.stringify(meas));

  const shoot = async (pos, tgt, fov, name) => {
    await pg.evaluate(({ pos, tgt, fov }) => {
      const v = window.__twin, T = window.__THREE, rig = v.deviceRig;
      const W = a => { const p = new T.Vector3(a[0], a[1], a[2]); return rig ? rig.localToWorld(p) : p; };
      const P = W(pos), Q = W(tgt);
      v._autoFrame = false; v.controls.enabled = false;
      v.camera.fov = fov; v.camera.updateProjectionMatrix();
      v.camera.position.copy(P); v.controls.target.copy(Q);
      v.camera.lookAt(Q); v.controls.update(); v.camera.updateMatrixWorld(true);
      const lb = document.querySelector('.lb-layer'); if (lb) lb.style.display = 'none';
      v.renderer.render(v.scene, v.camera);
    }, { pos, tgt, fov });
    await new Promise(r => setTimeout(r, 400));
    await pg.screenshot({ path: 'tools/qa/_scratch/round155/' + name + '.png' });
  };

  await shoot([-0.55, 2.55, 1.45], [0.10, 2.05, 2.18], 42, 'r_box_side');
  await shoot([0.30, 2.42, 2.55], [0.10, 2.05, 2.18], 40, 'r_box_iso');
  await b.close();
})();
