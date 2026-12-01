/* 第 156 轮 c：盒子台本体（工装03）自己的几何在格位里有没有高凸台，以及 142/143 的真实形状 */
const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'], protocolTimeout: 900000 });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 600 });
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await new Promise(r => setTimeout(r, 800));
  const out = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE;
    const R = n => +n.toFixed(4);
    // 世界坐标里的两格中心（由探针 b 实测：世界 = (−z, x)）
    const CELLSW = [{ x: 1.2356, z: 0.1107 }, { x: 1.2356, z: -0.0802 }, { x: 1.2356, z: 0.3004 }];
    const dump = (name) => {
      const o = v.scene.getObjectByName(name);
      if (!o) return { name, missing: true };
      o.updateMatrixWorld(true);
      const g = o.geometry, pos = g.attributes.position, idx = g.index;
      const m = o.matrixWorld;
      const a = new T.Vector3(), bb = new T.Vector3(), c = new T.Vector3();
      const cols = CELLSW.map(() => ({ n: 0, minY: 9, maxY: -9 }));
      const tri = idx ? idx.count / 3 : pos.count / 3;
      for (let t = 0; t < tri; t++) {
        const i0 = idx ? idx.getX(t * 3) : t * 3, i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1, i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
        a.fromBufferAttribute(pos, i0).applyMatrix4(m);
        bb.fromBufferAttribute(pos, i1).applyMatrix4(m);
        c.fromBufferAttribute(pos, i2).applyMatrix4(m);
        const x = (a.x + bb.x + c.x) / 3, y = (a.y + bb.y + c.y) / 3, z = (a.z + bb.z + c.z) / 3;
        CELLSW.forEach((cc, k) => {
          if (Math.abs(x - cc.x) < 0.06 && Math.abs(z - cc.z) < 0.06) {
            const col = cols[k]; col.n++; if (y < col.minY) col.minY = y; if (y > col.maxY) col.maxY = y;
          }
        });
      }
      const bbw = new T.Box3().setFromObject(o);
      return {
        name, tri, mat: o.material && o.material.name, visible: o.visible,
        bboxW: [R(bbw.min.x), R(bbw.min.y), R(bbw.min.z), R(bbw.max.x), R(bbw.max.y), R(bbw.max.z)],
        cols: cols.map(c2 => ({ n: c2.n, minY: c2.n ? R(c2.minY) : null, maxY: c2.n ? R(c2.maxY) : null })),
      };
    };
    return ['工作台_工装03', '工作台_工装142', '工作台_工装143'].map(dump);
  });
  console.log(JSON.stringify(out, null, 1));
  await b.close();
})();
