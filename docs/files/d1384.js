/* 第 153 轮 · 从台外（−x 侧）斜看三件并排 */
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
  await new Promise(r => setTimeout(r, 2200));

  await pg.evaluate(() => {
    document.querySelectorAll('.topbar,.panel,.toolbar,.hud,.card-info,.vp,.lb-layer,.dock,.rail-tab').forEach(e => e.style.display = 'none');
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
    await new Promise(r => setTimeout(r, 650));
    await pg.screenshot({ path: OUT + name + '.png' });
  };
  const C = [-2.525, 1.855, -0.643];
  // 从 −x 外侧看：三件沿 z 排开，屏幕上就是左→右
  await cam([C[0] - 2.30, C[1] + 0.55, C[2] + 0.55], C, 30, 'f1_out_45');
  await cam([C[0] - 2.10, C[1] + 0.40, C[2] + 1.15], C, 30, 'f2_out_30');
  await cam([C[0] - 1.55, C[1] + 0.30, C[2] + 0.30], C, 34, 'f3_out_close');
  await cam([C[0] - 3.20, C[1] + 0.80, C[2] + 1.60], C, 28, 'f4_out_wide');
  // 从台内侧（+x）看，模拟用户截图的角度
  await cam([C[0] + 1.75, C[1] + 0.62, C[2] + 0.35], C, 30, 'g1_in_45');
  await cam([C[0] + 1.25, C[1] + 0.48, C[2] + 0.15], C, 33, 'g2_in_close');
  await cam([C[0] + 2.60, C[1] + 0.95, C[2] + 0.55], C, 26, 'g3_in_wide');
  // 与件同高的低机位（模拟用户截图：板面在画面里接近竖直）
  await cam([C[0] - 1.45, C[1] - 0.02, C[2] + 0.30], C, 32, 'k1_low');
  await cam([C[0] - 1.80, C[1] + 0.02, C[2] + 0.55], C, 30, 'k2_low_wide');
  await cam([C[0] - 1.20, C[1] + 0.10, C[2] + 0.20], C, 35, 'k3_low_close');
  await b.close();
})();
