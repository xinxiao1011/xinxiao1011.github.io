/* 第 160 轮 f：A/B 隐藏两台黑件看差异 + 摄像头2 上方环槽的水平射线归属 */
const puppeteer = require('puppeteer-core');
const DIR = 'tools/qa/_scratch/round160';
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'], protocolTimeout: 900000 });
  const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 860 });
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await new Promise(r => setTimeout(r, 1500));
  const cam = async (pos, tgt, fov) => {
    await pg.evaluate(({ pos, tgt, fov }) => {
      const v = window.__twin;
      v._autoFrame = false; v.controls.enabled = false;
      v.camera.fov = fov; v.camera.updateProjectionMatrix();
      v.camera.position.set(pos[0], pos[1], pos[2]);
      v.controls.target.set(tgt[0], tgt[1], tgt[2]);
      v.camera.lookAt(v.controls.target); v.controls.update(); v.camera.updateMatrixWorld(true);
      const lb = document.querySelector('.lb-layer'); if (lb) lb.style.display = 'none';
      v.renderer.render(v.scene, v.camera);
    }, { pos, tgt, fov });
    await new Promise(r => setTimeout(r, 450));
  };
  const setVis = async (name, vis) => pg.evaluate(({ name, vis }) => {
    const o = window.__twin.scene.getObjectByName(name); if (o) o.visible = vis;
  }, { name, vis });
  const shot = async n => pg.screenshot({ path: DIR + '/' + n + '.png' });

  // 摄像头 1 A/B
  await cam([-2.05, 2.95, 2.05], [-0.75, 2.45, 0.95], 40);
  await shot('f1_cam1_on');
  await setVis('摄像头_黑', false); await cam([-2.05, 2.95, 2.05], [-0.75, 2.45, 0.95], 40); await shot('f2_cam1_off');
  await setVis('摄像头_黑', true);

  // 摄像头 2 A/B
  await cam([-2.52, 2.42, 0.58], [-2.18, 2.48, 0.01], 26);
  await shot('f3_cam2_on');
  await setVis('摄像头2_黑', false); await cam([-2.52, 2.42, 0.58], [-2.18, 2.48, 0.01], 26); await shot('f4_cam2_off');
  await setVis('摄像头2_黑', true);

  // 水平射线：从 z+ 打向摄像头2 轴线，按高度扫描，看命中谁
  const rays = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, R = n => +n.toFixed(4);
    const out = [];
    for (let y = 2.38; y <= 2.58; y += 0.01) {
      const rc = new T.Raycaster(new T.Vector3(-2.1786, y, 0.60), new T.Vector3(0, 0, -1));
      const h = rc.intersectObjects(v.meshes, false)[0];
      out.push([R(y), h ? (h.object.name + ':' + R(h.point.z)) : '-', h ? (h.object.userData.cn || '') : '']);
    }
    return out;
  });
  console.log(JSON.stringify(rays));
  await b.close();
})();
