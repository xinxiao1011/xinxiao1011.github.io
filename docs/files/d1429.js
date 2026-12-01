/* 第 156 轮 b：弄清 BATCH_* 与盒子台的坐标帧 —— 合批网格在世界系里到底落在哪，开挖坐标是否对得上 */
const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'], protocolTimeout: 900000 });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 600 });
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await new Promise(r => setTimeout(r, 800));
  const out = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, rig = v.deviceRig;
    const R = n => +n.toFixed(4);
    const res = { rig: null, batches: [], cellHits: {} };
    if (rig) {
      const p = new T.Vector3(); rig.getWorldPosition(p);
      res.rig = { ry: +rig.rotation.y.toFixed(4), world: [R(p.x), R(p.y), R(p.z)] };
    }
    const batches = [];
    v.scene.traverse(o => { if (o.isMesh && /^BATCH_/.test(o.name)) batches.push(o); });
    res.batchCount = batches.length;
    for (const o of batches.slice(0, 40)) {
      const e = o.matrixWorld.elements;
      const ident = Math.abs(e[0] - 1) < 1e-6 && Math.abs(e[12]) < 1e-6 && Math.abs(e[13]) < 1e-6 && Math.abs(e[14]) < 1e-6;
      const tri = o.geometry.index ? o.geometry.index.count / 3 : 0;
      if (tri > 5000) res.batches.push({ name: o.name, tris: tri, ident: !!ident, parent: o.parent && o.parent.name, pos: [R(e[12]), R(e[13]), R(e[14])] });
    }
    // 两格中心：分别按「设备局部帧」和「世界帧」去数 y 2.16~2.19 的三角面
    const CELLS = [{ x: 0.1107, z: -1.2356 }, { x: -0.0802, z: -1.2356 }];
    const probe = (cx, cz, label) => {
      let n = 0, minY = 9, maxY = -9;
      for (const o of batches) {
        const g = o.geometry, pos = g.attributes.position, idx = g.index;
        if (!idx) continue;
        const m = o.matrixWorld;
        const a = new T.Vector3(), bb = new T.Vector3(), c = new T.Vector3();
        for (let i = 0; i < idx.count; i += 3) {
          a.fromBufferAttribute(pos, idx.getX(i)).applyMatrix4(m);
          bb.fromBufferAttribute(pos, idx.getX(i + 1)).applyMatrix4(m);
          c.fromBufferAttribute(pos, idx.getX(i + 2)).applyMatrix4(m);
          const x = (a.x + bb.x + c.x) / 3, y = (a.y + bb.y + c.y) / 3, z = (a.z + bb.z + c.z) / 3;
          if (Math.abs(x - cx) < 0.06 && Math.abs(z - cz) < 0.06) { n++; if (y < minY) minY = y; if (y > maxY) maxY = y; }
        }
      }
      res.cellHits[label] = { n, minY: n ? R(minY) : null, maxY: n ? R(maxY) : null };
    };
    probe(0.1107, -1.2356, 'local_second');
    probe(1.2356, 0.1107, 'world_second');
    probe(-0.0802, -1.2356, 'local_third');
    probe(1.2356, -0.0802, 'world_third');
    return res;
  });
  console.log(JSON.stringify(out, null, 1));
  await b.close();
})();
