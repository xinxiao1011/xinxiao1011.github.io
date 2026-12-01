/* 第 153 轮 · 带标签的交付图：确认「成品桥 1/2/3」标签落在红/白/黑三件上 */
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const OUT = 'tools/qa/_scratch/round153/';
fs.mkdirSync(OUT, { recursive: true });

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
    document.querySelectorAll('.topbar,.panel,.toolbar,.hud,.card-info,.vp,.dock,.rail-tab').forEach(e => e.style.display = 'none');
    const s = document.getElementById('stage'); s.style.gridColumn = '1 / -1'; s.style.gridRow = '1 / -1';
    document.getElementById('app').style.gridTemplateColumns = '1fr';
    window.dispatchEvent(new Event('resize'));
  });
  const cam = async (p, t, f, name) => {
    await pg.evaluate((p, t, f) => {
      const v = window.__twin, T = window.__THREE;
      v._autoFrame = false; v.controls.enabled = false;
      v.camera.up.set(0, 1, 0);
      v.camera.position.set(p[0], p[1], p[2]);
      v.camera.fov = f; v.camera.near = 0.02; v.camera.far = 3000;
      v.camera.updateProjectionMatrix();
      v.controls.target.set(t[0], t[1], t[2]);
      v.camera.lookAt(new T.Vector3(t[0], t[1], t[2]));
      v.camera.updateMatrixWorld(true);
    }, p, t, f);
    await new Promise(r => setTimeout(r, 1200));
    await pg.screenshot({ path: OUT + name + '.png' });
  };
  const C = [-2.525, 1.855, -0.643];
  await cam([C[0] - 2.55, C[1] + 0.95, C[2] + 0.75], C, 32, 'h1_labels');
  await cam([C[0] - 1.60, C[1] + 0.55, C[2] + 0.42], C, 34, 'h2_labels_close');
  // 正侧向、与件同高：三件在屏幕上拉开，标签不会叠成一列
  await cam([C[0] - 2.35, C[1] + 0.08, C[2] + 0.02], C, 30, 'h3_labels_side');
  await cam([C[0] - 1.95, C[1] + 0.28, C[2] + 0.02], C, 33, 'h4_labels_side_close');

  const picked = await pg.evaluate(() => {
    const v = window.__twin;
    return v.labels.filter(l => /成品桥/.test(l.text || '')).map(l => l.text);
  });
  console.log('labels:', JSON.stringify(picked));
  await b.close();
})();
