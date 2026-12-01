/* 第 160 轮 h：孤立显示 摄像头_黑 / 摄像头2_黑（只留它们，其余全隐） */
const puppeteer = require('puppeteer-core');
const DIR = 'tools/qa/_scratch/round160';
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'], protocolTimeout: 900000 });
  const pg = await b.newPage(); await pg.setViewport({ width: 1000, height: 900 });
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await new Promise(r => setTimeout(r, 1500));
  const iso = async (keep) => pg.evaluate(({ keep }) => {
    const v = window.__twin, T = window.__THREE;
    if (!window.__iso) {
      window.__iso = [];
      v.scene.traverse(x => { if (x.isMesh) { window.__iso.push([x, x.visible]); } });
    }
    for (const [x, vis] of window.__iso) x.visible = vis;
    if (keep) {
      for (const [x] of window.__iso) x.visible = false;
      for (const n of keep) { const o = v.scene.getObjectByName(n); if (o) o.visible = true; }
    }
    v.scene.background = new T.Color(0x0d1014);
  }, { keep });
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
    await new Promise(r => setTimeout(r, 400));
  };
  await iso(['摄像头_黑']);
  await cam([-2.4, 2.6, 2.4], [-0.76, 2.4, 0.96], 34); await pg.screenshot({ path: DIR + '/h1_cam1_only.png' });
  await cam([-0.76, 3.9, 1.9], [-0.76, 2.6, 0.96], 34); await pg.screenshot({ path: DIR + '/h2_cam1_top.png' });
  await iso(['摄像头2_黑']);
  await cam([-2.9, 2.35, 0.9], [-2.18, 2.47, 0.01], 22); await pg.screenshot({ path: DIR + '/h3_cam2_only.png' });
  await iso([]);
  await b.close();
})();
