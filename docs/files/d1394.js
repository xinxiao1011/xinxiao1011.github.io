/* 第 154 轮 · 交付截图（完整 UI） */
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
  await new Promise(r => setTimeout(r, 1700));

  const shoot = async (pos, tgt, fov, name, labels) => {
    await pg.evaluate(({ pos, tgt, fov, labels }) => {
      const v = window.__twin;
      v._autoFrame = false; v.controls.enabled = false;
      v.camera.fov = fov; v.camera.updateProjectionMatrix();
      v.camera.position.set(pos[0], pos[1], pos[2]);
      v.controls.target.set(tgt[0], tgt[1], tgt[2]);
      v.camera.lookAt(v.controls.target); v.controls.update();
      v.camera.updateMatrixWorld(true);
      const lb = document.querySelector('.lb-layer');
      if (lb) lb.style.display = labels ? '' : 'none';
      v.renderer.render(v.scene, v.camera);
    }, { pos, tgt, fov, labels: !!labels });
    await new Promise(r => setTimeout(r, 450));
    await pg.screenshot({ path: 'tools/qa/_scratch/round154/' + name + '.png' });
  };

  const C = [1.27, 1.90, 0.667];

  // 1) 主图：台内侧看两片滑桥（带标签，能对上名字）
  await shoot([0.286, 2.705, 0.273], C, 34, 'f1_main_labels', true);
  // 2) 同一机位不带标签
  await shoot([0.286, 2.705, 0.273], C, 34, 'f2_main_clean', false);
  // 3) 近景
  await shoot([0.72, 2.32, 0.28], [1.27, 1.95, 0.667], 40, 'f3_close', false);
  // 4) 稍远，与整台设备同框
  await shoot([-0.55, 3.05, -1.55], [0.95, 1.95, 0.35], 42, 'f4_wide', false);
  // 5) 设备特写档（按钮视角）
  await pg.evaluate(() => { const v = window.__twin; v._ovMid = true; v.overviewView(true); });
  await new Promise(r => setTimeout(r, 900));
  await pg.screenshot({ path: 'tools/qa/_scratch/round154/f5_device.png' });

  await b.close();
})();
