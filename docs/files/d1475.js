/* 第 160 轮 a：两台摄像头（工装67 / 工装41）现状 —— bbox / 材质 / 可见性 / 三角面 / 在哪个批次里 */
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
    const res = {};
    for (const nm of ['工作台_工装67', '工作台_工装41']) {
      const o = v.scene.getObjectByName(nm);
      if (!o) { res[nm] = { err: 'no node' }; continue; }
      o.updateMatrixWorld(true);
      const bb = new T.Box3().setFromObject(o);
      const g = o.geometry, pos = g.attributes.position, idx = g.index;
      const tri = idx ? idx.count / 3 : pos.count / 3;
      const info = {
        vis: o.visible, parent: o.parent && o.parent.name, type: o.type,
        mat: o.material && { name: o.material.name, color: '#' + (o.material.color ? o.material.color.getHexString() : '?'), type: o.material.type },
        matArr: Array.isArray(o.material), tri, verts: pos.count,
        uv: !!g.attributes.uv, nor: !!g.attributes.normal,
        bb: [R(bb.min.x), R(bb.max.x), R(bb.min.y), R(bb.max.y), R(bb.min.z), R(bb.max.z)],
        ud: JSON.parse(JSON.stringify(o.userData || {})),
        children: o.children.map(k => k.name + ':' + (k.isMesh ? 'mesh' : k.type)),
      };
      // 该 bbox 内的批次三角面数 + 其它重合件
      const near = [];
      v.scene.traverse(x => {
        if (!x.isMesh || x === o || !x.geometry) return;
        const B = new T.Box3().setFromObject(x);
        const inter = B.clone().intersect(bb);
        if (inter.isEmpty()) return;
        const sz = inter.getSize(new T.Vector3());
        if (sz.x * sz.y * sz.z < 1e-7) return;
        const it = { n: x.name, vis: x.visible, mat: x.material && x.material.name,
          bb: [R(B.min.x), R(B.max.x), R(B.min.y), R(B.max.y), R(B.min.z), R(B.max.z)], ov: +sz.x.toFixed(3) };
        if (/^BATCH_/.test(x.name)) {
          // 数落在 bbox 内的三角面（质心）
          const gg = x.geometry, p2 = gg.attributes.position, i2 = gg.index;
          const mw = x.matrixWorld, a = new T.Vector3(), b2 = new T.Vector3(), c = new T.Vector3(), ct = new T.Vector3();
          let n = 0;
          const cnt = i2 ? i2.count : p2.count;
          for (let i = 0; i < cnt; i += 3) {
            const j0 = i2 ? i2.getX(i) : i, j1 = i2 ? i2.getX(i + 1) : i + 1, j2 = i2 ? i2.getX(i + 2) : i + 2;
            a.fromBufferAttribute(p2, j0); b2.fromBufferAttribute(p2, j1); c.fromBufferAttribute(p2, j2);
            ct.copy(a).add(b2).add(c).divideScalar(3).applyMatrix4(mw);
            if (ct.x > bb.min.x - 0.002 && ct.x < bb.max.x + 0.002 &&
                ct.y > bb.min.y - 0.002 && ct.y < bb.max.y + 0.002 &&
                ct.z > bb.min.z - 0.002 && ct.z < bb.max.z + 0.002) n++;
          }
          it.inBox = n;
        }
        near.push(it);
      });
      info.near = near.sort((p, q) => (q.inBox || 0) - (p.inBox || 0)).slice(0, 12);
      res[nm] = info;
    }
    return res;
  });
  console.log(JSON.stringify(out, null, 1));
  await b.close();
})();
