/* 第 160 轮 g：把两台黑件临时染洋红，确认它们到底覆盖哪些像素 */
const puppeteer = require('puppeteer-core');
const DIR = 'tools/qa/_scratch/round160';
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'], protocolTimeout: 900000 });
  const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 860 });
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await new Promise(r => setTimeout(r, 1500));
  const paint = async (hex) => pg.evaluate(({ hex }) => {
    for (const n of ['摄像头_黑', '摄像头2_黑']) {
      const o = window.__twin.scene.getObjectByName(n);
      if (!o) continue;
      o.material.color.set(hex);
      o.material.emissive = new window.__THREE.Color(hex);
      o.material.emissiveIntensity = 0.55;
      o.material.needsUpdate = true;
    }
  }, { hex });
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
  await paint(0xff00ff);
  await cam([-2.05, 2.95, 2.05], [-0.75, 2.45, 0.95], 40); await pg.screenshot({ path: DIR + '/g1_cam1_magenta.png' });
  await cam([-0.85, 2.55, 2.55], [-0.72, 2.62, 0.98], 36); await pg.screenshot({ path: DIR + '/g2_cam1_close_magenta.png' });
  await cam([-2.52, 2.42, 0.58], [-2.18, 2.48, 0.01], 26); await pg.screenshot({ path: DIR + '/g3_cam2_magenta.png' });
  await b.close();
})();
