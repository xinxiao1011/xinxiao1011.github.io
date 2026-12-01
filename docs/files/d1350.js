/* 第 147 轮：场景清空后的体检 —— 页面报错、场景节点、渲染统计 */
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
  pg.on('requestfailed', r => errs.push('REQFAIL ' + r.url()));

  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 240000 });
  await new Promise(r => setTimeout(r, 3000));

  const info = await pg.evaluate(() => {
    const v = window.__twin;
    const root = v.scene.children.map(c => c.name || c.type);
    const named = [];
    v.scene.traverse(o => { if (o.name && /^LAB_|^BLD_/.test(o.name)) named.push(o.name); });
    const ri = v.renderer.info;
    return {
      root,
      labBldNodes: named.slice(0, 10),
      labBldCount: named.length,
      hasLab: !!v.lab, hasBuilding: !!v.building,
      gridVisible: v.grid ? v.grid.visible : null,
      ringScale: v.ring ? +v.ring.scale.x.toFixed(3) : null,
      calls: ri.render.calls, tris: ri.render.triangles,
      fps: v.fps || null,
      cam: v.camera.position.toArray().map(n => +n.toFixed(2)),
    };
  });
  console.log(JSON.stringify({ info, errs: errs.slice(0, 12) }, null, 1));

  for (const [n, p, t] of [
    ['a_default', null, null],
    ['a_wide', [8.2, 4.2, 9.6], [0, 1.7, 0]],
  ]) {
    if (p) {
      await pg.evaluate((p, t) => {
        const v = window.__twin, T = window.__THREE;
        v.controls.enabled = false;
        v.camera.position.set(p[0], p[1], p[2]);
        v.controls.target.set(t[0], t[1], t[2]);
        v.camera.lookAt(new T.Vector3(t[0], t[1], t[2]));
        v.camera.updateMatrixWorld(true);
      }, p, t);
      await new Promise(r => setTimeout(r, 500));
    }
    await pg.screenshot({ path: OUT + n + '.png' });
  }
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
