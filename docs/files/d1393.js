/* 第 154 轮 · 白色参数扫描：同一机位渲染 5 组，横排比对 */
const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new',
    args: ['--no-sandbox', '--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'],
    protocolTimeout: 900000,
  });
  const pg = await b.newPage();
  await pg.setViewport({ width: 1200, height: 760 });
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await new Promise(r => setTimeout(r, 1500));

  await pg.evaluate(() => {
    const v = window.__twin;
    document.querySelectorAll('.topbar,.dock,.rail-tab,.toolbar,.hud,.vp,.card-info,.statusbar,footer').forEach(e => e.style.display = 'none');
    const st = document.getElementById('stage'); st.style.gridColumn = '1 / -1'; st.style.gridRow = '1 / -1';
    document.getElementById('app').style.gridTemplateColumns = '1fr';
    document.getElementById('app').style.gridTemplateRows = '1fr';
    window.dispatchEvent(new Event('resize'));
    v._autoFrame = false; v.controls.enabled = false;
    v.camera.fov = 34; v.camera.updateProjectionMatrix();
    v.camera.position.set(0.72, 2.32, 0.28);
    v.controls.target.set(1.27, 1.95, 0.667);
    v.camera.lookAt(v.controls.target); v.controls.update();
    const lb = document.querySelector('.lb-layer'); if (lb) lb.style.display = 'none';
  });
  await new Promise(r => setTimeout(r, 700));

  // 方案：albedo / rough / env / clearcoat
  const CASES = [
    { k: 'A 当前', color: 0xf0f2ee, rough: 0.40, env: 0.98, cc: 0.45 },
    { k: 'B 压亮', color: 0xe9ebe7, rough: 0.46, env: 0.80, cc: 0.40 },
    { k: 'C 更哑', color: 0xe9ebe7, rough: 0.52, env: 0.72, cc: 0.32 },
    { k: 'D 半光', color: 0xeceeeb, rough: 0.38, env: 0.88, cc: 0.55 },
    { k: 'E 偏暖', color: 0xeee9e2, rough: 0.46, env: 0.80, cc: 0.40 },
  ];

  for (const c of CASES) {
    await pg.evaluate((c) => {
      const v = window.__twin;
      for (const n of ['工作台_工装53', '工作台_工装54']) {
        const m = v.scene.getObjectByName(n);
        m.material.color.setHex(c.color);
        m.material.roughness = c.rough;
        m.material.envMapIntensity = c.env;
        m.material.clearcoat = c.cc;
        m.material.needsUpdate = true;
      }
      v.renderer.render(v.scene, v.camera);
    }, c);
    await new Promise(r => setTimeout(r, 380));
    await pg.screenshot({ path: 'tools/qa/_scratch/round154/sw_' + c.k.split(' ')[0] + '.png' });
    console.log('shot', c.k);
  }
  await b.close();
})();
