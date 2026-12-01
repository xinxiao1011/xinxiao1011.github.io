/* 第 150 轮 · 铝型材材质交付图
   1) 默认视角（带 UI）  2) 设备特写（带 UI）  3-6) 无 UI 近景（端面 / 抽屉 / 45° / 台面交接） */
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const OUT = 'tools/qa/_scratch/round150/';
(async () => {
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new',
    args: ['--no-sandbox', '--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'],
    protocolTimeout: 900000,
  });
  const pg = await b.newPage();
  await pg.setViewport({ width: 1600, height: 900 });
  const logs = [];
  pg.on('console', m => logs.push(m.type() + ': ' + m.text()));
  pg.on('pageerror', e => logs.push('PAGEERROR: ' + e.message));
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await new Promise(r => setTimeout(r, 3200));

  await pg.screenshot({ path: OUT + 'c0_default.png' });
  await pg.click('#btn-focus');
  await new Promise(r => setTimeout(r, 2800));
  await pg.screenshot({ path: OUT + 'c1_device.png' });

  await pg.evaluate(() => {
    document.querySelectorAll('.topbar,.panel,.toolbar,.hud,.card-info,.vp,.lb-layer').forEach(e => e.style.display = 'none');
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
      v.camera.fov = f; v.camera.near = 0.03; v.camera.far = 3000;
      v.camera.updateProjectionMatrix();
      v.controls.target.set(t[0], t[1], t[2]);
      v.camera.lookAt(new T.Vector3(t[0], t[1], t[2]));
      v.camera.updateMatrixWorld(true);
    }, p, t, f);
    await new Promise(r => setTimeout(r, 700));
    await pg.screenshot({ path: OUT + name + '.png' });
  };
  await cam([3.9, 1.05, 5.1], [0.6, 0.95, 1.9], 34, 'c2_end');
  await cam([5.4, 1.15, 0.2], [1.3, 0.95, -1.4], 36, 'c3_drawer');
  await cam([3.2, 1.9, 3.2], [0.2, 0.9, 0.2], 42, 'c4_iso');
  await cam([2.2, 1.0, 3.9], [0.3, 0.95, 2.2], 26, 'c5_close');
  await cam([1.9, 2.25, 1.5], [0.8, 1.62, 0.6], 30, 'c6_topframe');

  const perf = await pg.evaluate(() => {
    const v = window.__twin;
    return { calls: v.renderer.info.render.calls, tris: v.renderer.info.render.triangles,
             geos: v.renderer.info.memory.geometries, tex: v.renderer.info.memory.textures };
  });
  console.log(JSON.stringify(perf));
  fs.writeFileSync(OUT + 'console_c.txt', logs.join('\n'));
  console.log('errors:', logs.filter(l => /PAGEERROR|error:/i.test(l)).length);
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
