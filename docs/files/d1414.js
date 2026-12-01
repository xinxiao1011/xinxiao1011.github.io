/* 第 155 轮 n：列出 台面09 上 2.03 以上朝上面的三角形位置，判断是不是两条导轨 */
const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'], protocolTimeout: 900000 });
  const pg = await b.newPage(); await pg.setViewport({ width: 800, height: 600 });
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await new Promise(r => setTimeout(r, 500));
  const out = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, rig = v.deviceRig;
    const inv = rig ? rig.matrixWorld.clone().invert() : new T.Matrix4();
    const R = n => +n.toFixed(4);
    const o = v.scene.getObjectByName('工作台_台面09');
    o.updateMatrixWorld(true);
    const m = new T.Matrix4().multiplyMatrices(inv, o.matrixWorld);
    const nm = new T.Matrix3().getNormalMatrix(m);
    const g = o.geometry, pos = g.attributes.position, nor = g.attributes.normal, idx = g.index;
    const tri = idx ? idx.count / 3 : pos.count / 3;
    const a = new T.Vector3(), bb = new T.Vector3(), c = new T.Vector3(), n = new T.Vector3();
    const res = [];
    for (let t = 0; t < tri; t++) {
      const i0 = idx ? idx.getX(t*3) : t*3, i1 = idx ? idx.getX(t*3+1) : t*3+1, i2 = idx ? idx.getX(t*3+2) : t*3+2;
      a.fromBufferAttribute(pos,i0).applyMatrix4(m); bb.fromBufferAttribute(pos,i1).applyMatrix4(m); c.fromBufferAttribute(pos,i2).applyMatrix4(m);
      n.fromBufferAttribute(nor,i0).applyMatrix3(nm).normalize();
      if (n.y < 0.9) continue;
      const y = (a.y+bb.y+c.y)/3;
      if (y < 2.02) continue;
      res.push([R(Math.min(a.x,bb.x,c.x)), R(Math.max(a.x,bb.x,c.x)), R(Math.min(a.z,bb.z,c.z)), R(Math.max(a.z,bb.z,c.z)), R(y)]);
    }
    return res;
  });
  out.forEach(r => console.log(r.join('  |  ')));
  console.log('count', out.length);
  await b.close();
})();
