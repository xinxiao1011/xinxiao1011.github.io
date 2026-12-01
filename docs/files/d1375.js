/* 第 151 轮 · 流程动态复核（盒子/盒盖跟随，掉头后是否贴合爪口） */
const puppeteer = require('puppeteer-core');
const OUT = 'tools/qa/_scratch/round151/';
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
  await new Promise(r => setTimeout(r, 2500));

  await pg.evaluate(() => {
    document.querySelectorAll('.topbar,.panel,.toolbar,.hud,.card-info,.vp,.lb-layer').forEach(e => e.style.display = 'none');
    const s = document.getElementById('stage'); s.style.gridColumn = '1 / -1'; s.style.gridRow = '1 / -1';
    document.getElementById('app').style.gridTemplateColumns = '1fr';
    window.dispatchEvent(new Event('resize'));
  });

  const run = await pg.evaluate(() => {
    const a = window.__twin.flowAction;
    a.trigger();
    let n = 0;
    const marks = {};
    while (a.active && n < 26000) {
      a.update(1 / 60); n++;
      if (!marks['s' + a.stage]) marks['s' + a.stage] = n;
    }
    return { frames: n, stage: a.stage, seg: a.seg, marks };
  });
  console.log(JSON.stringify(run));

  const cam = async (p, t, f, name) => {
    await pg.evaluate((p, t, f) => {
      const v = window.__twin, T = window.__THREE;
      v._autoFrame = false; v.controls.enabled = false;
      v.camera.up.set(0, 1, 0);
      v.camera.position.set(p[0], p[1], p[2]);
      v.camera.fov = f; v.camera.near = 0.03; v.camera.far = 3000;
      v.camera.updateProjectionMatrix();
      v.controls.target.set(t[0], t[1], t[2]);
      v.camera.lookAt(new T.Vector3(t[0], t[1], t[2]));
      v.camera.updateMatrixWorld(true);
    }, p, t, f);
    await new Promise(r => setTimeout(r, 600));
    await pg.screenshot({ path: OUT + name + '.png' });
  };
  await cam([3.8, 3.0, 4.6], [0.4, 2.0, -1.4], 38, 'c6_flow');
  await cam([1.6, 2.9, 2.4], [0.35, 2.1, -1.5], 32, 'c7_flow_close');
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
