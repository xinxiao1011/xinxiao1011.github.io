/* 第 147 轮交付图：默认中景 / 楼体总览 / 街景 / 设备特写 */
const puppeteer = require('puppeteer-core');
const OUT = 'tools/qa/_scratch/round147/';
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'], protocolTimeout: 900000 });
  const pg = await b.newPage(); await pg.setViewport({ width: 1600, height: 900 });
  const errs = [];
  pg.on('pageerror', e => errs.push('PAGEERROR ' + e.message));
  pg.on('console', m => { if (m.type() === 'error') errs.push('CONSOLE ' + m.text()); });
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await new Promise(r => setTimeout(r, 3200));

  await pg.screenshot({ path: OUT + 's_default.png' });          // 打开第一眼（26→21 m 中景）

  await pg.evaluate(() => window.__twin.overviewView(false));
  await new Promise(r => setTimeout(r, 700));
  await pg.screenshot({ path: OUT + 's_overview.png' });         // 楼体总览

  await pg.evaluate(() => window.__twin.resetView());
  await new Promise(r => setTimeout(r, 700));
  await pg.screenshot({ path: OUT + 's_bench.png' });            // 设备特写

  const cam = async (p, t, f) => {
    await pg.evaluate((p, t, f) => {
      const v = window.__twin, T = window.__THREE;
      v._autoFrame = false; v.controls.enabled = false;
      v.camera.up.set(0, 1, 0);
      v.camera.position.set(p[0], p[1], p[2]);
      v.camera.fov = f; v.camera.near = 0.05; v.camera.far = 3000;
      v.camera.updateProjectionMatrix();
      v.controls.target.set(t[0], t[1], t[2]);
      v.camera.lookAt(new T.Vector3(t[0], t[1], t[2]));
      v.camera.updateMatrixWorld(true);
    }, p, t, f);
    await new Promise(r => setTimeout(r, 600));
  };
  await cam([2, 1.7, 200], [0, 38, 0], 45);
  await pg.screenshot({ path: OUT + 's_street.png' });
  await cam([-52, 1.7, 132], [0, 34, 0], 45);
  await pg.screenshot({ path: OUT + 's_street2.png' });
  await cam([120, 96, 165], [0, 0, 0], 40);
  await pg.screenshot({ path: OUT + 's_aerial.png' });
  console.log('errs', JSON.stringify(errs.slice(0, 6)));
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
