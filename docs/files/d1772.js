/* 第146轮：屋顶站名塔 —— 交付图 + 短探测 */
const puppeteer = require('puppeteer-core');
const OUT = 'tools/qa/_scratch/round146/';
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox', '--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'], protocolTimeout: 900000 });
  const pg = await b.newPage(); await pg.setViewport({ width: 1500, height: 860 });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 240000 });
  await new Promise(r => setTimeout(r, 2600));
  await pg.evaluate(() => {
    document.querySelectorAll('.topbar,.panel,.toolbar,.hud,.card-info,.vp,.lb-layer').forEach(e => e.style.display = 'none');
    const s = document.getElementById('stage'); s.style.gridColumn = '1 / -1'; s.style.gridRow = '1 / -1';
    document.getElementById('app').style.gridTemplateColumns = '1fr';
    window.dispatchEvent(new Event('resize'));
    window.__twin.building.state.cutaway = false;
  });
  await new Promise(r => setTimeout(r, 700));
  const take = async (n, p, t, fov) => {
    await pg.evaluate((p, t, fov) => {
      const v = window.__twin, T = window.__THREE;
      v.controls.enabled = false; v.camera.up.set(0, 1, 0);
      v.camera.position.set(p[0], p[1], p[2]);
      v.camera.fov = fov; v.camera.updateProjectionMatrix();
      v.controls.target.set(t[0], t[1], t[2]);
      v.camera.lookAt(new T.Vector3(t[0], t[1], t[2])); v.camera.updateMatrixWorld(true);
    }, p, t, fov);
    await new Promise(r => setTimeout(r, 650));
    await pg.screenshot({ path: OUT + n + '.png' });
  };
  await take('e_hero',   [23.5, 11.5, 28], [0, 5.0, -1.2], 44);
  await take('e_full2',  [-24, 10.5, 26],  [0, 5.0, -1.6], 44);
  await take('e_street', [1.5, 1.9, 29],   [0, 5.4, 2.0],  30);
  await take('e_sign',   [7.0, 10.6, 20],  [0, 10.45, 7.0], 30);
  await take('e_front',  [0, 10.4, 26],    [0, 10.45, 7.0], 26);
  await take('e_near',   [4.6, 11.9, 13.6],[2.0, 10.5, 7.0], 34);
  await take('e_entry',  [10.6, 3.4, 15.2],[4.3, 4.4, 7.4],38);

  const info = await pg.evaluate(() => {
    const T = window.__THREE, v = window.__twin, s = v.building.sign;
    const bb = new T.Box3();
    for (const m of s.letters) bb.expandByObject(m);
    return {
      sign: { W: s.W, cy: s.cy, top: s.top, letters: s.letters.length / 2 },
      lettersBox: [bb.min.toArray().map(n => +n.toFixed(2)), bb.max.toArray().map(n => +n.toFixed(2))],
      calls: v.renderer.info.render.calls,
      tris: v.renderer.info.render.triangles,
    };
  });
  console.log(JSON.stringify(info));
  console.log('ERR', errs.join(' | ') || 'none');
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
