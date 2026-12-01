/* 第 162 轮 a：加热台（工作台_工装72）现状 —— bbox / 材质 / 三角面 / 法线分带 / 邻件 / 面分区 */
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
    const o = v.scene.getObjectByName('工作台_工装72');
    if (!o) return { err: 'no node' };
    o.updateMatrixWorld(true);
    const bb = new T.Box3().setFromObject(o);
    const g = o.geometry, pos = g.attributes.position, nor = g.attributes.normal, idx = g.index;
    const tri = idx ? idx.count / 3 : pos.count / 3;
    const m = o.matrixWorld, nm = new T.Matrix3().getNormalMatrix(m);
    const a = new T.Vector3(), b2 = new T.Vector3(), c = new T.Vector3(), n = new T.Vector3();
    // 按法线方向分带 + 各带三角面 y 范围（世界）
    const bands = {};
    for (let t = 0; t < tri; t++) {
      const i0 = idx ? idx.getX(t*3) : t*3, i1 = idx ? idx.getX(t*3+1) : t*3+1, i2 = idx ? idx.getX(t*3+2) : t*3+2;
      a.fromBufferAttribute(pos,i0).applyMatrix4(m); b2.fromBufferAttribute(pos,i1).applyMatrix4(m); c.fromBufferAttribute(pos,i2).applyMatrix4(m);
      n.fromBufferAttribute(nor,i0).applyMatrix3(nm).normalize();
      let key = 'other';
      if (Math.abs(n.y) > 0.8) key = n.y > 0 ? 'top(+y)' : 'bottom(-y)';
      else if (Math.abs(n.x) > 0.8) key = 'side_x';
      else if (Math.abs(n.z) > 0.8) key = 'side_z';
      const yc = (a.y + b2.y + c.y) / 3;
      bands[key] = bands[key] || { cnt: 0, ymin: 1e9, ymax: -1e9, xmin: 1e9, xmax: -1e9, zmin: 1e9, zmax: -1e9 };
      const bd = bands[key]; bd.cnt++;
      bd.ymin = Math.min(bd.ymin, yc); bd.ymax = Math.max(bd.ymax, yc);
      bd.xmin = Math.min(bd.xmin, a.x, b2.x, c.x); bd.xmax = Math.max(bd.xmax, a.x, b2.x, c.x);
      bd.zmin = Math.min(bd.zmin, a.z, b2.z, c.z); bd.zmax = Math.max(bd.zmax, a.z, b2.z, c.z);
    }
    const bandArr = Object.keys(bands).map(k => ({ band: k, ...bands[k], cnt: bands[k].cnt }))
      .sort((p,q) => q.cnt - p.cnt);
    // 邻件
    const near = [];
    v.scene.traverse(x => {
      if (!x.isMesh || x === o) return;
      const B = new T.Box3().setFromObject(x);
      const inter = B.clone().intersect(bb);
      if (inter.isEmpty()) return;
      const sz = inter.getSize(new T.Vector3());
      if (sz.x * sz.y * sz.z < 1e-6) return;
      near.push({ n: x.name, vis: x.visible, mat: x.material && x.material.name,
        x: [R(B.min.x), R(B.max.x)], y: [R(B.min.y), R(B.max.y)], z: [R(B.min.z), R(B.max.z)] });
    });
    return {
      name: o.name, vis: o.visible, parent: o.parent && o.parent.name,
      mat: o.material && { name: o.material.name, color: '#' + (o.material.color ? o.material.color.getHexString() : '?'), type: o.material.type },
      batchSpan: o.userData && o.userData.batchSpan ? { batch: o.userData.batchSpan.batch && o.userData.batchSpan.batch.name, tri: o.userData.batchSpan.tri, count: o.userData.batchSpan.count } : null,
      tri, verts: pos.count,
      bb: [R(bb.min.x), R(bb.max.x), R(bb.min.y), R(bb.max.y), R(bb.min.z), R(bb.max.z)],
      size: [R(bb.max.x-bb.min.x), R(bb.max.y-bb.min.y), R(bb.max.z-bb.min.z)],
      bands: bandArr, near: near.slice(0, 30),
      children: o.children.map(k => k.name + ':' + (k.isMesh ? 'mesh' : k.type)),
    };
  });
  console.log(JSON.stringify(out, null, 1));
  await b.close();
})();
