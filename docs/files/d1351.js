/* 第 147 轮：凯旋国际场景体检 + 多机位截图 */
const puppeteer = require('puppeteer-core');
const OUT = 'tools/qa/_scratch/round147/';

(async () => {
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new',
    args: ['--no-sandbox', '--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'],
    protocolTimeout: 900000,
  });
  const pg = await b.newPage();
  await pg.setViewport({ width: 1600, height: 900 });
  const errs = [];
  pg.on('pageerror', e => errs.push('PAGEERROR ' + e.message));
  pg.on('console', m => { if (m.type() === 'error') errs.push('CONSOLE ' + m.text()); });

  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await new Promise(r => setTimeout(r, 3500));

  const info = await pg.evaluate(() => {
    const v = window.__twin, ri = v.renderer.info;
    let kx = 0;
    v.scene.traverse(o => { if (o.name && /^KX_/.test(o.name)) kx++; });
    return {
      kxNodes: kx,
      calls: ri.render.calls, tris: ri.render.triangles,
      cam: v.camera.position.toArray().map(n => +n.toFixed(2)),
      target: v.controls.target.toArray().map(n => +n.toFixed(2)),
      mode: v.viewMode,
      fog: [v.scene.fog.near, v.scene.fog.far],
    };
  });
  console.log(JSON.stringify({ info, errs: errs.slice(0, 10) }, null, 1));

  const shoot = async (name, pos, tgt, fov) => {
    if (pos) {
      await pg.evaluate((p, t, f) => {
        const v = window.__twin, T = window.__THREE;
        v.controls.enabled = false; v._autoFrame = false;
        v.camera.up.set(0, 1, 0);
        v.camera.position.set(p[0], p[1], p[2]);
        v.camera.fov = f || 45;
        v.camera.near = 0.05; v.camera.far = 3000;
        v.camera.updateProjectionMatrix();
        v.controls.target.set(t[0], t[1], t[2]);
        v.camera.lookAt(new T.Vector3(t[0], t[1], t[2]));
        v.camera.updateMatrixWorld(true);
      }, pos, tgt, fov);
      await new Promise(r => setTimeout(r, 450));
    }
    await pg.screenshot({ path: OUT + name + '.png' });
  };

  await shoot('b_overview', null, null);
  await shoot('b_street', [2, 1.7, 196], [0, 40, 0], 45);
  await shoot('b_street2', [-46, 1.7, 150], [0, 34, 0], 45);
  await shoot('b_aerial', [150, 130, 190], [0, 0, 0], 40);
  await shoot('b_lobby', [0, 1.75, 17], [0, 2.4, 0], 50);
  await shoot('b_gate', [0, 7.0, 62], [0, 7.0, 0], 42);
  await shoot('b_gate2', [-9, 3.2, 34], [0, 2.6, 0], 46);
  await shoot('b_bench', [3.52, 4.78, 3.91], [0, 1.6, 0], 45);

  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
