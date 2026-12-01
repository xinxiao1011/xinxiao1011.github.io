/* 第 155 轮 k：精确量「带面」轮廓矩形（按法线朝上 + 高度区间筛选三角面） */
const puppeteer = require('puppeteer-core');

(async () => {
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new',
    args: ['--no-sandbox', '--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'],
    protocolTimeout: 900000,
  });
  const pg = await b.newPage();
  await pg.setViewport({ width: 800, height: 600 });
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await new Promise(r => setTimeout(r, 600));

  const out = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, rig = v.deviceRig;
    const inv = rig ? rig.matrixWorld.clone().invert() : new T.Matrix4();
    const R = n => +n.toFixed(5);
    const rect = (name, y0, y1) => {
      const o = v.scene.getObjectByName(name);
      o.updateMatrixWorld(true);
      const m = new T.Matrix4().multiplyMatrices(inv, o.matrixWorld);
      const nm = new T.Matrix3().getNormalMatrix(m);
      const g = o.geometry, pos = g.attributes.position, nor = g.attributes.normal, idx = g.index;
      const tri = idx ? idx.count / 3 : pos.count / 3;
      const a = new T.Vector3(), bb = new T.Vector3(), c = new T.Vector3(), n = new T.Vector3();
      let x0 = 9, x1 = -9, z0 = 9, z1 = -9, cnt = 0, area = 0, ymin = 9, ymax = -9;
      for (let t = 0; t < tri; t++) {
        const i0 = idx ? idx.getX(t * 3) : t * 3, i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1, i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
        a.fromBufferAttribute(pos, i0).applyMatrix4(m);
        bb.fromBufferAttribute(pos, i1).applyMatrix4(m);
        c.fromBufferAttribute(pos, i2).applyMatrix4(m);
        n.fromBufferAttribute(nor, i0).applyMatrix3(nm).normalize();
        if (n.y < 0.9) continue;
        const y = (a.y + bb.y + c.y) / 3;
        if (y < y0 || y > y1) continue;
        cnt++;
        ymin = Math.min(ymin, a.y, bb.y, c.y); ymax = Math.max(ymax, a.y, bb.y, c.y);
        for (const p of [a, bb, c]) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z); }
        const ux = bb.x - a.x, uz = bb.z - a.z, vx = c.x - a.x, vz = c.z - a.z;
        area += Math.abs(ux * vz - uz * vx) / 2;
      }
      return { name, tris: cnt, area: +area.toFixed(4), x: [R(x0), R(x1)], z: [R(z0), R(z1)], y: [R(ymin), R(ymax)],
        size: [R(x1 - x0), R(z1 - z0)], center: [R((x0 + x1) / 2), R((z0 + z1) / 2)] };
    };
    return {
      // 台面04：中间凸起带面（2.0088）
      b04: rect('工作台_台面04', 2.0075, 2.02),
      // 台面04：两侧导轨面（2.0065）
      r04: rect('工作台_台面04', 2.0050, 2.0075),
      // 台面09：带槽底（2.0096）
      b09: rect('工作台_台面09', 2.0050, 2.0130),
      // 台面09：两侧导轨顶（2.0364）
      r09: rect('工作台_台面09', 2.0300, 2.0400),
    };
  });
  console.log(JSON.stringify(out, null, 1));
  await b.close();
})();
