/* 第 159 轮 z：交付图（三格盒子全红/全绿、用户机位、点选流程盒） */
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const DIR = 'tools/qa/_scratch/round159';
if (!fs.existsSync(DIR)) fs.mkdirSync(DIR, { recursive: true });
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'], protocolTimeout: 900000 });
  const pg = await b.newPage(); await pg.setViewport({ width: 1600, height: 900 });
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await new Promise(r => setTimeout(r, 1800));
  const snap = async (n) => { await new Promise(r => setTimeout(r, 520)); await pg.screenshot({ path: DIR + '/' + n + '.png' }); };
  const shoot = async (pos, tgt, fov, name, labels) => {
    await pg.evaluate(({ pos, tgt, fov, labels }) => {
      const v = window.__twin;
      v._autoFrame = false; v.controls.enabled = false;
      v.camera.fov = fov; v.camera.updateProjectionMatrix();
      v.camera.position.set(pos[0], pos[1], pos[2]);
      v.controls.target.set(tgt[0], tgt[1], tgt[2]);
      v.camera.lookAt(v.controls.target); v.controls.update(); v.camera.updateMatrixWorld(true);
      const lb = document.querySelector('.lb-layer'); if (lb) lb.style.display = labels ? '' : 'none';
      v.renderer.render(v.scene, v.camera);
    }, { pos, tgt, fov, labels: !!labels });
    await snap(name);
  };
  const C = [1.235, 2.10, 0.10];
  await shoot([0.88, 2.30, 0.62], C, 30, '01_三格盒子_用户机位', false);
  await shoot([1.62, 2.42, 0.72], C, 32, '02_三格盒子_斜视', false);
  await shoot([1.235, 2.86, 0.12], C, 30, '03_三格盒子_俯视', false);
  await shoot([1.05, 2.22, -0.44], C, 32, '04_三格盒子_反向', false);
  // 点选流程盒：验证射线选中本体
  const sel = await pg.evaluate(() => {
    const v = window.__twin;
    const o = v.scene.getObjectByName('流程盒_盒体');
    v.select(o);
    v.renderer.render(v.scene, v.camera);
    return { n: o.name, mat: o.material.name, col: '#' + o.material.color.getHexString() };
  });
  console.log('SEL ' + JSON.stringify(sel));
  await snap('05_选中流程盒盒体');
  await pg.evaluate(() => { const v = window.__twin; v.clearSelection(); });
  await pg.evaluate(() => { const v = window.__twin; v.resetView && v.resetView(); const lb = document.querySelector('.lb-layer'); if (lb) lb.style.display = ''; });
  await snap('06_整机_带标签');
  await pg.evaluate(() => { const lb = document.querySelector('.lb-layer'); if (lb) lb.style.display = 'none'; });
  await snap('07_整机_无标签');
  await b.close();
})();
