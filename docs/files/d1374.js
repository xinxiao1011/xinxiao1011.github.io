/* 第 151 轮 · 掉头交付图（含流程动态确认） */
const puppeteer = require('puppeteer-core');
const fs = require('fs');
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
  const logs = [];
  pg.on('console', m => logs.push(m.type() + ': ' + m.text()));
  pg.on('pageerror', e => logs.push('PAGEERROR: ' + e.message));
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await new Promise(r => setTimeout(r, 3000));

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
  await cam([0.2, 16.5, 0.3], [0, 0, 0], 40, 'c2_top');       // 俯视：横在框内
  await cam([0.1, 1.9, 8.6], [0, 1.6, 0], 40, 'c3_gate');     // 门内正看 HMI 面
  await cam([6.2, 2.2, 7.0], [0, 1.5, 0], 40, 'c4_iso');      // 3/4
  await cam([-5.2, 1.4, 5.0], [0, 1.3, 0], 40, 'c5_orange');  // 橙端柜

  // 流程前段：确认夹爪/盒子跟着走（世界坐标已改为设备坐标）
  await pg.click('#btn-play');
  await new Promise(r => setTimeout(r, 26000));
  await cam([4.6, 2.6, 5.4], [0, 2.0, -0.6], 40, 'c6_flow');
  await new Promise(r => setTimeout(r, 2000));
  await cam([3.4, 2.7, 3.6], [0, 2.1, -1.0], 34, 'c7_flow_close');

  const perf = await pg.evaluate(() => {
    const v = window.__twin;
    return { calls: v.renderer.info.render.calls, tris: v.renderer.info.render.triangles,
             rig: v.deviceRig ? v.deviceRig.children.length : 0, rotY: v.deviceRig ? v.deviceRig.rotation.y : null };
  });
  console.log(JSON.stringify(perf));
  fs.writeFileSync(OUT + 'console_c.txt', logs.join('\n'));
  console.log('errors:', logs.filter(l => /PAGEERROR|error:/i.test(l)).length);
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
