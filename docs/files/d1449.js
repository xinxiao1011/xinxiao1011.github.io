/* 第 157 轮 h：整机默认视角 + 点选校验（工装02 / 工装03 可点，且高亮能回退） */
const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'], protocolTimeout: 900000 });
  const pg = await b.newPage(); await pg.setViewport({ width: 1600, height: 900 });
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await new Promise(r => setTimeout(r, 1800));
  const snap = async (n) => { await new Promise(r => setTimeout(r, 500)); await pg.screenshot({ path: 'tools/qa/_scratch/round157/' + n + '.png' }); };
  await pg.evaluate(() => { const v = window.__twin; v.resetView && v.resetView(); });
  await pg.evaluate(() => { const lb = document.querySelector('.lb-layer'); if (lb) lb.style.display = ''; });
  await snap('h1_default_labels');
  await pg.evaluate(() => { const lb = document.querySelector('.lb-layer'); if (lb) lb.style.display = 'none'; });
  await snap('h2_default_clean');

  // 点选：先摆好机位
  await pg.evaluate(() => {
    const v = window.__twin;
    v._autoFrame = false; v.controls.enabled = false;
    v.camera.fov = 34; v.camera.updateProjectionMatrix();
    v.camera.position.set(2.05, 2.62, 1.20); v.controls.target.set(1.60, 2.10, 0.05);
    v.camera.lookAt(v.controls.target); v.controls.update(); v.camera.updateMatrixWorld(true);
    v.renderer.render(v.scene, v.camera);
  });
  await new Promise(r => setTimeout(r, 400));
  const click = async (w, tag) => {
    const pt = await pg.evaluate((w) => {
      const v = window.__twin, T = window.__THREE;
      const p = new T.Vector3(w[0], w[1], w[2]).project(v.camera);
      return { x: (p.x + 1) / 2 * window.innerWidth, y: (1 - p.y) / 2 * window.innerHeight };
    }, w);
    await pg.mouse.click(pt.x, pt.y);
    await new Promise(r => setTimeout(r, 300));
    const sel = await pg.evaluate(() => { const s = window.__twin.selected; return s ? { n: s.name, mat: s.material && s.material.name, col: s.material && s.material.color && '#' + s.material.color.getHexString() } : null; });
    console.log(tag, '→', JSON.stringify(sel));
  };
  await click([1.70, 2.0678, 0.10], '下层台板(02)');
  await click([2.05, 2.3899, 0.10], '上层台板(02)');
  await click([1.15, 2.0678, 0.10], '盒子台底板(03)');
  // 取消选择后颜色是否回到白
  const back = await pg.evaluate(() => { const v = window.__twin; v.clearSelection && v.clearSelection(); const o = v.scene.getObjectByName('工作台_工装02'); return o.material && '#' + o.material.color.getHexString(); });
  console.log('取消选择后 工装02 颜色 →', back);
  await snap('h3_pick_after');
  await b.close();
})();
