/* 第 156 轮 j：按真实设备坐标点选（盒台三格） */
const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'], protocolTimeout: 900000 });
  const pg = await b.newPage(); await pg.setViewport({ width: 1600, height: 900 });
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await new Promise(r => setTimeout(r, 1500));
  await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, rig = v.deviceRig;
    const W = a => { const p = new T.Vector3(a[0], a[1], a[2]); return rig ? rig.localToWorld(p) : p; };
    v._autoFrame = false; v.controls.enabled = false;
    v.camera.fov = 40; v.camera.updateProjectionMatrix();
    v.camera.position.copy(W([0.55, 2.30, -1.80])); v.controls.target.copy(W([0.11, 2.12, -1.236]));
    v.camera.lookAt(v.controls.target); v.controls.update(); v.camera.updateMatrixWorld(true);
    const lb = document.querySelector('.lb-layer'); if (lb) lb.style.display = 'none';
    v.renderer.render(v.scene, v.camera);
  });
  await new Promise(r => setTimeout(r, 400));
  const click = async (local, tag) => {
    const pt = await pg.evaluate((local) => {
      const v = window.__twin, T = window.__THREE, rig = v.deviceRig;
      const p = new T.Vector3(local[0], local[1], local[2]);
      if (rig) rig.localToWorld(p);
      p.project(v.camera);
      return { x: (p.x + 1) / 2 * window.innerWidth, y: (1 - p.y) / 2 * window.innerHeight };
    }, local);
    await pg.mouse.click(pt.x, pt.y);
    await new Promise(r => setTimeout(r, 300));
    const sel = await pg.evaluate(() => { const s = window.__twin.selected; return s ? s.name : null; });
    console.log(tag, '→', sel);
  };
  await click([0.30, 2.1728, -1.10], '底板(盒台面)');
  await click([0.3004, 2.1823, -1.2356], '第一格盒盖');
  await click([0.1107, 2.1823, -1.2356], '第二格盒盖');
  await click([-0.0802, 2.1823, -1.2356], '第三格盒盖(142)');
  await b.close();
})();
