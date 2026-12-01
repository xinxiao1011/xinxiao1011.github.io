/* 第 162 轮 f：检查 BATCH_新_深灰件 里工装72 的 870 面（span.tri 起）在批次局部坐标下的 y 分布 */
const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'], protocolTimeout: 900000 });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await new Promise(r => setTimeout(r, 1200));
  const out = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, R = n => +n.toFixed(4);
    // 原件在批次里的区间已经被 #paintHotPlate 删了，但这里重新从原件几何拿世界坐标对照。
    // 更直接：看加热台_顶板 / 加热台_机身 这两个新 mesh 的世界 bbox 和 y 分布
    const res = {};
    for (const nm of ['加热台_顶板', '加热台_机身']) {
      const m = v.scene.getObjectByName(nm);
      if (!m) { res[nm] = 'missing'; continue; }
      m.updateMatrixWorld(true);
      const bb = new T.Box3().setFromObject(m);
      res[nm] = {
        bb: [R(bb.min.x), R(bb.max.x), R(bb.min.y), R(bb.max.y), R(bb.min.z), R(bb.max.z)],
        size: [R(bb.max.x-bb.min.x), R(bb.max.y-bb.min.y), R(bb.max.z-bb.min.z)],
      };
    }
    // 原件世界 bbox（应仍在场景，visible=false）
    const o = v.scene.getObjectByName('工作台_工装72');
    if (o) { o.updateMatrixWorld(true); const bb = new T.Box3().setFromObject(o); res.orig = [R(bb.min.x),R(bb.max.x),R(bb.min.y),R(bb.max.y),R(bb.min.z),R(bb.max.z)]; }
    return res;
  });
  console.log(JSON.stringify(out, null, 1));
  await b.close();
})();
