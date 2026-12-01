/* 第 158 轮 a：校准斜台（工作台_工装105）现状 —— bbox / 材质 / 勾选可见性 / 三角面 / 邻件 */
const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'], protocolTimeout: 900000 });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
  pg.on('console', m => { const t = m.text(); if (t.includes('[Twin]')) console.log('LOG ' + t); });
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await new Promise(r => setTimeout(r, 1200));
  const out = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, R = n => +n.toFixed(4);
    const o = v.scene.getObjectByName('工作台_工装105');
    if (!o) return { err: 'no node' };
    o.updateMatrixWorld(true);
    const bb = new T.Box3().setFromObject(o);
    const g = o.geometry, pos = g.attributes.position, nor = g.attributes.normal, idx = g.index;
    const tri = idx ? idx.count / 3 : pos.count / 3;
    // 法线分布（世界系）
    const m = o.matrixWorld, nm = new T.Matrix3().getNormalMatrix(m);
    const n = new T.Vector3(), a = new T.Vector3(), bb2 = new T.Vector3(), c = new T.Vector3();
    const buckets = {};
    let area = 0;
    for (let t = 0; t < tri; t++) {
      const i0 = idx ? idx.getX(t*3) : t*3, i1 = idx ? idx.getX(t*3+1) : t*3+1, i2 = idx ? idx.getX(t*3+2) : t*3+2;
      a.fromBufferAttribute(pos,i0).applyMatrix4(m); bb2.fromBufferAttribute(pos,i1).applyMatrix4(m); c.fromBufferAttribute(pos,i2).applyMatrix4(m);
      n.fromBufferAttribute(nor,i0).applyMatrix3(nm).normalize();
      const A = new T.Vector3().subVectors(bb2,a).cross(new T.Vector3().subVectors(c,a)).length()/2;
      area += A;
      const k = [R(n.x), R(n.y), R(n.z)].join(',');
      buckets[k] = buckets[k] || { n: 0, area: 0 };
      buckets[k].n++; buckets[k].area += A;
    }
    const norms = Object.keys(buckets).map(k => ({ n: k, cnt: buckets[k].n, area: +buckets[k].area.toFixed(4) }))
      .sort((p, q) => q.area - p.area).slice(0, 10);
    // 该件 bbox 范围内的其它 mesh
    const near = [];
    v.scene.traverse(x => {
      if (!x.isMesh || x === o) return;
      const B = new T.Box3().setFromObject(x);
      const inter = B.clone().intersect(bb);
      if (inter.isEmpty()) return;
      const sz = inter.getSize(new T.Vector3());
      if (sz.x * sz.y * sz.z < 1e-6) return;
      near.push({ n: x.name, vis: x.visible, mat: x.material && x.material.name,
        x: [R(B.min.x), R(B.max.x)], y: [R(B.min.y), R(B.max.y)], z: [R(B.min.z), R(B.max.z)], vol: +sz.x.toFixed(3) });
    });
    return {
      name: o.name, vis: o.visible, parent: o.parent && o.parent.name,
      mat: o.material && { name: o.material.name, color: '#' + (o.material.color ? o.material.color.getHexString() : '?'), type: o.material.type },
      matArr: Array.isArray(o.material), tri, verts: pos.count,
      bb: [R(bb.min.x), R(bb.max.x), R(bb.min.y), R(bb.max.y), R(bb.min.z), R(bb.max.z)],
      area: +area.toFixed(4), norms, near: near.slice(0, 30),
      children: o.children.map(k => k.name + ':' + (k.isMesh ? 'mesh' : k.type)),
    };
  });
  console.log(JSON.stringify(out, null, 1));
  await b.close();
})();
