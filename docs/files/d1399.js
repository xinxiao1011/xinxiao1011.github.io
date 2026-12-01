/* 第 155 轮 b：量两条传送带的「顶面」几何 —— 找出法线朝上的三角形，统计它们的高度分层与外轮廓 */
const puppeteer = require('puppeteer-core');
const fs = require('fs');

(async () => {
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new',
    args: ['--no-sandbox', '--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'],
    protocolTimeout: 900000,
  });
  const pg = await b.newPage();
  await pg.setViewport({ width: 1600, height: 900 });
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await new Promise(r => setTimeout(r, 1000));

  const out = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, rig = v.deviceRig;
    const inv = rig ? rig.matrixWorld.clone().invert() : new T.Matrix4();
    const R = n => +n.toFixed(4);
    const find = n => v.scene.getObjectByName(n);
    const res = {};
    for (const name of ['工作台_台面04', '工作台_台面09']) {
      const o = find(name);
      if (!o) { res[name] = 'MISSING'; continue; }
      o.updateMatrixWorld(true);
      const g = o.geometry;
      const pos = g.attributes.position, nor = g.attributes.normal, idx = g.index;
      const m = new T.Matrix4().multiplyMatrices(inv, o.matrixWorld);   // 顶点 → 设备坐标
      const nm = new T.Matrix3().getNormalMatrix(m);
      const tri = idx ? idx.count / 3 : pos.count / 3;
      const bands = new Map();     // y 分层 → {count, xmin..}
      const upTris = [];
      const a = new T.Vector3(), bb = new T.Vector3(), c = new T.Vector3(), n = new T.Vector3();
      for (let t = 0; t < tri; t++) {
        const i0 = idx ? idx.getX(t * 3) : t * 3;
        const i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1;
        const i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
        a.fromBufferAttribute(pos, i0).applyMatrix4(m);
        bb.fromBufferAttribute(pos, i1).applyMatrix4(m);
        c.fromBufferAttribute(pos, i2).applyMatrix4(m);
        n.fromBufferAttribute(nor, i0).applyMatrix3(nm).normalize();
        if (n.y < 0.92) continue;                     // 只取朝上的面
        const y = (a.y + bb.y + c.y) / 3;
        const k = Math.round(y * 200) / 200;          // 5 mm 分档
        let e = bands.get(k);
        if (!e) { e = { y: k, n: 0, x0: 9, x1: -9, z0: 9, z1: -9, area: 0 }; bands.set(k, e); }
        e.n++;
        for (const p of [a, bb, c]) {
          e.x0 = Math.min(e.x0, p.x); e.x1 = Math.max(e.x1, p.x);
          e.z0 = Math.min(e.z0, p.z); e.z1 = Math.max(e.z1, p.z);
        }
        const ux = bb.x - a.x, uz = bb.z - a.z, vx = c.x - a.x, vz = c.z - a.z;
        e.area += Math.abs(ux * vz - uz * vx) / 2;
        upTris.push({ y, x0: Math.min(a.x, bb.x, c.x), x1: Math.max(a.x, bb.x, c.x), z0: Math.min(a.z, bb.z, c.z), z1: Math.max(a.z, bb.z, c.z) });
      }
      const list = [...bands.values()].sort((p, q) => q.y - p.y).map(e => ({
        y: R(e.y), tris: e.n, area: +e.area.toFixed(3),
        x: [R(e.x0), R(e.x1)], z: [R(e.z0), R(e.z1)],
      }));
      res[name] = { tris: tri, upFaces: upTris.length, bands: list };
    }
    return res;
  });

  fs.writeFileSync('tools/qa/_scratch/probe155b.json', JSON.stringify(out, null, 1));
  console.log(JSON.stringify(out, null, 1));
  await b.close();
})();
