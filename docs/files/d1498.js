/* 第 162 轮 h：dump 加热台 870 面在批次顶点坐标下的 y 中心分布（在 paintHotPlate 之前的状态不好拿，
   这里直接对「加热台_顶板」和「加热台_机身」的顶点做世界坐标 y 直方图，看是否有面被分错层 */
const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'], protocolTimeout: 900000 });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await new Promise(r => setTimeout(r, 1200));
  const out = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, R = n => +n.toFixed(4);
    const res = {};
    for (const nm of ['加热台_顶板', '加热台_机身']) {
      const m = v.scene.getObjectByName(nm);
      if (!m) { res[nm] = 'missing'; continue; }
      m.updateMatrixWorld(true);
      const g = m.geometry, pos = g.attributes.position;
      const mw = m.matrixWorld;
      const a = new T.Vector3();
      const hist = {};
      for (let i = 0; i < pos.count; i++) {
        a.fromBufferAttribute(pos, i).applyMatrix4(mw);
        const k = (Math.round(a.y * 20) / 20).toFixed(2);
        hist[k] = (hist[k] || 0) + 1;
      }
      res[nm] = { verts: pos.count, yHist: hist };
    }
    return res;
  });
  console.log(JSON.stringify(out, null, 1));
  await b.close();
})();
