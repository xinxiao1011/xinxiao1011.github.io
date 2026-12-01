/* 第 162 轮 c：加热台（工装72）三角面按 y 高度细分为带，找出顶板/箱体/支脚的分界 */
const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'], protocolTimeout: 900000 });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await new Promise(r => setTimeout(r, 1200));
  const out = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, R = n => +n.toFixed(4);
    const o = v.scene.getObjectByName('工作台_工装72');
    o.updateMatrixWorld(true);
    const g = o.geometry, pos = g.attributes.position, idx = g.index;
    const tri = idx.count / 3;
    const m = o.matrixWorld;
    const a = new T.Vector3(), b2 = new T.Vector3(), c = new T.Vector3();
    // 逐三角面：世界 y 中心 + 法线，做直方图
    const hist = {};   // ycm -> {cnt, area, topNorm, sideNorm}
    for (let t = 0; t < tri; t++) {
      a.fromBufferAttribute(pos, idx.getX(t*3)).applyMatrix4(m);
      b2.fromBufferAttribute(pos, idx.getX(t*3+1)).applyMatrix4(m);
      c.fromBufferAttribute(pos, idx.getX(t*3+2)).applyMatrix4(m);
      const yc = (a.y + b2.y + c.y) / 3;
      const bucket = R(yc * 50) / 50;  // 2cm 分桶
      const key = bucket.toFixed(2);
      hist[key] = hist[key] || { cnt: 0, ymin: 1e9, ymax: -1e9, area: 0 };
      hist[key].cnt++;
      hist[key].ymin = Math.min(hist[key].ymin, Math.min(a.y, b2.y, c.y));
      hist[key].ymax = Math.max(hist[key].ymax, Math.max(a.y, b2.y, c.y));
      hist[key].area += new T.Vector3().subVectors(b2, a).cross(new T.Vector3().subVectors(c, a)).length() / 2;
    }
    const rows = Object.keys(hist).map(k => ({ ycm: +k, cnt: hist[k].cnt, ymin: R(hist[k].ymin), ymax: R(hist[k].ymax), area: +hist[k].area.toFixed(4) }))
      .sort((p, q) => q.ymax - p.ymax);
    // 顶面面板的确切范围：法线朝 +y 的面里，找最高的一块连续区域
    return { rows };
  });
  console.log(JSON.stringify(out, null, 1));
  await b.close();
})();
