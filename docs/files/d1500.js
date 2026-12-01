/* 第 162 轮 j：加热台 870 面精细 y 直方图（0.01 精度）+ 每带的法线方向 */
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
    const g = o.geometry, pos = g.attributes.position, nor = g.attributes.normal, idx = g.index;
    const m = o.matrixWorld, nm = new T.Matrix3().getNormalMatrix(m);
    const tri = idx.count / 3;
    const a = new T.Vector3(), b2 = new T.Vector3(), c = new T.Vector3(), n = new T.Vector3();
    // 直方图：y 中心 + 法线分量
    const hist = {};  // ybin -> {cnt, up, horiz, down, area}
    for (let t = 0; t < tri; t++) {
      a.fromBufferAttribute(pos, idx.getX(t*3)).applyMatrix4(m);
      b2.fromBufferAttribute(pos, idx.getX(t*3+1)).applyMatrix4(m);
      c.fromBufferAttribute(pos, idx.getX(t*3+2)).applyMatrix4(m);
      n.fromBufferAttribute(nor, idx.getX(t*3)).applyMatrix3(nm).normalize();
      const yc = (a.y + b2.y + c.y) / 3;
      const bin = (Math.round(yc * 100) / 100).toFixed(2);
      hist[bin] = hist[bin] || { cnt: 0, up: 0, horiz: 0, down: 0, area: 0 };
      hist[bin].cnt++;
      if (n.y > 0.8) hist[bin].up++;
      else if (n.y < -0.8) hist[bin].down++;
      else hist[bin].horiz++;
      hist[bin].area += new T.Vector3().subVectors(b2,a).cross(new T.Vector3().subVectors(c,a)).length()/2;
    }
    const rows = Object.keys(hist).sort((p,q)=>+q-+p).map(k => ({
      y: k, cnt: hist[k].cnt, up: hist[k].up, horiz: hist[k].horiz, down: hist[k].down, area: +hist[k].area.toFixed(4)
    }));
    return rows;
  });
  console.log(JSON.stringify(out, null, 1));
  await b.close();
})();
