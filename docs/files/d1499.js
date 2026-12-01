/* 第 162 轮 i：临时改 paintHotPlate 前，先 dump 批次里工装72 的 870 面原始顶点 y + 法线，
   用「加热台_顶板/机身」当前 mesh 的顶点反推（它们已经是批次顶点+单位矩阵） */
const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'], protocolTimeout: 900000 });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await new Promise(r => setTimeout(r, 1200));
  const out = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, R = n => +n.toFixed(4);
    // 用原件（工作台_工装72，世界坐标）几何 + 世界矩阵，重新按「法线+世界y」分带，验证正确面数
    const o = v.scene.getObjectByName('工作台_工装72');
    o.updateMatrixWorld(true);
    const g = o.geometry, pos = g.attributes.position, nor = g.attributes.normal, idx = g.index;
    const m = o.matrixWorld, nm = new T.Matrix3().getNormalMatrix(m);
    const tri = idx.count / 3;
    const a = new T.Vector3(), b2 = new T.Vector3(), c = new T.Vector3(), n = new T.Vector3();
    // 分类：按世界法线 + 世界 y 中心
    const buckets = { topUp: 0, topRim: 0, side: 0, bottom: 0, other: 0 };
    const yHist = {};
    for (let t = 0; t < tri; t++) {
      a.fromBufferAttribute(pos, idx.getX(t*3)).applyMatrix4(m);
      b2.fromBufferAttribute(pos, idx.getX(t*3+1)).applyMatrix4(m);
      c.fromBufferAttribute(pos, idx.getX(t*3+2)).applyMatrix4(m);
      n.fromBufferAttribute(nor, idx.getX(t*3)).applyMatrix3(nm).normalize();
      const yc = (a.y + b2.y + c.y) / 3;
      const k = (Math.round(yc * 20) / 20).toFixed(2);
      yHist[k] = (yHist[k] || 0) + 1;
      if (n.y > 0.8) buckets.topUp++;
      else if (Math.abs(n.y) < 0.2) { if (yc > 1.84) buckets.topRim++; else buckets.side++; }
      else if (n.y < -0.8) buckets.bottom++;
      else buckets.other++;
    }
    return { tri, buckets, yHist };
  });
  console.log(JSON.stringify(out, null, 1));
  await b.close();
})();
