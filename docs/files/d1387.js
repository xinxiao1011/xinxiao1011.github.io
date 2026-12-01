/* 第 153 轮 · 交互验证：部件树点选 → 高亮；取消 → 回到红/白/黑 */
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
  const errs = [];
  pg.on('pageerror', e => errs.push(e.message));
  await pg.setViewport({ width: 1600, height: 900 });
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await new Promise(r => setTimeout(r, 2000));

  await pg.evaluate(() => window.__rails.set('left', true));
  await new Promise(r => setTimeout(r, 800));
  await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE;
    v._autoFrame = false; v.controls.enabled = false;
    v.camera.position.set(-5.4, 2.4, 0.4);
    v.camera.fov = 32; v.camera.updateProjectionMatrix();
    v.controls.target.set(-2.5, 1.85, -0.65);
    v.camera.lookAt(new T.Vector3(-2.5, 1.85, -0.65));
  });
  await new Promise(r => setTimeout(r, 800));
  await pg.screenshot({ path: OUT + 'm0_before.png' });

  await pg.click('.leaf[data-name="工作台_工装37"]');
  await new Promise(r => setTimeout(r, 600));
  await pg.screenshot({ path: OUT + 'm1_selected.png' });
  const sel = await pg.evaluate(() => ({
    hud: document.getElementById('hud-sel').textContent,
    active: document.querySelector('.leaf.is-active') ? document.querySelector('.leaf.is-active').dataset.name : null,
    mat: window.__twin.scene.getObjectByName('工作台_工装37').material.color.getHexString(),
  }));

  await pg.evaluate(() => window.__twin.select(null));
  await new Promise(r => setTimeout(r, 600));
  await pg.screenshot({ path: OUT + 'm2_deselected.png' });
  const after = await pg.evaluate(() => {
    const m = window.__twin.scene.getObjectByName('工作台_工装37');
    return { mat: m.material.name, color: m.material.color.getHexString() };
  });

  // 一键设备特写
  await pg.evaluate(() => window.__rails.set('left', false));
  await pg.click('#btn-focus');
  await new Promise(r => setTimeout(r, 2500));
  await pg.screenshot({ path: OUT + 'm3_focus.png' });

  const perf = await pg.evaluate(() => ({
    calls: window.__twin.renderer.info.render.calls,
    tris: window.__twin.renderer.info.render.triangles,
    fps: document.getElementById('hud-fps').textContent,
  }));
  console.log('selected:', JSON.stringify(sel), 'afterDesel:', JSON.stringify(after));
  console.log('perf:', JSON.stringify(perf), 'errs:', JSON.stringify(errs));
  await b.close();
})();
