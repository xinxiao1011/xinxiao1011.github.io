/* 第 157 轮 e：工装02 顶面分层 + 该区域各件 bbox */
const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'], protocolTimeout: 900000 });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await new Promise(r => setTimeout(r, 1200));
  const out = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, R = n => +n.toFixed(4);
    const o = v.scene.getObjectByName('工作台_工装02');
    o.updateMatrixWorld(true);
    const g = o.geometry, pos = g.attributes.position, nor = g.attributes.normal, idx = g.index;
    const m = o.matrixWorld, nm = new T.Matrix3().getNormalMatrix(m);
    const a = new T.Vector3(), bb = new T.Vector3(), c = new T.Vector3(), n = new T.Vector3();
    const tri = idx ? idx.count / 3 : pos.count / 3;
    const bands = {};
    for (let t = 0; t < tri; t++) {
      const i0 = idx ? idx.getX(t*3) : t*3, i1 = idx ? idx.getX(t*3+1) : t*3+1, i2 = idx ? idx.getX(t*3+2) : t*3+2;
      a.fromBufferAttribute(pos,i0).applyMatrix4(m); bb.fromBufferAttribute(pos,i1).applyMatrix4(m); c.fromBufferAttribute(pos,i2).applyMatrix4(m);
      n.fromBufferAttribute(nor,i0).applyMatrix3(nm).normalize();
      if (n.y < 0.95) continue;
      const y = R((a.y+bb.y+c.y)/3);
      const area = new T.Vector3().subVectors(bb,a).cross(new T.Vector3().subVectors(c,a)).length()/2;
      bands[y] = bands[y] || { n: 0, area: 0, x0: 9, x1: -9, z0: 9, z1: -9 };
      const B = bands[y]; B.n++; B.area += area;
      B.x0 = Math.min(B.x0, a.x, bb.x, c.x); B.x1 = Math.max(B.x1, a.x, bb.x, c.x);
      B.z0 = Math.min(B.z0, a.z, bb.z, c.z); B.z1 = Math.max(B.z1, a.z, bb.z, c.z);
    }
    const rows = Object.keys(bands).map(k => ({ y: +k, n: bands[k].n, area: +bands[k].area.toFixed(4), x: [R(bands[k].x0), R(bands[k].x1)], z: [R(bands[k].z0), R(bands[k].z1)] }))
      .sort((p, q) => q.area - p.area).slice(0, 12);
    const boxes = [];
    v.scene.traverse(x => {
      if (!x.isMesh) return;
      const bb2 = new T.Box3().setFromObject(x);
      if (bb2.max.x < 1.45 || bb2.min.x > 2.35) return;
      if (bb2.min.z > 0.5 || bb2.max.z < -0.3) return;
      if (bb2.max.y < 1.95) return;
      boxes.push({ n: x.name, vis: x.visible, top: R(bb2.max.y), x: [R(bb2.min.x), R(bb2.max.x)], y: [R(bb2.min.y), R(bb2.max.y)], z: [R(bb2.min.z), R(bb2.max.z)], mat: x.material && x.material.name });
    });
    return { size: [R(bb2size(0)), 0], rows, boxes };
    function bb2size(i){ return 0; }
  });
  console.log('工装02 顶面分层：');
  out.rows.forEach(r => console.log(JSON.stringify(r)));
  console.log('--- 该区域 mesh ---');
  out.boxes.forEach(r => console.log(JSON.stringify(r)));
  await b.close();
})();
