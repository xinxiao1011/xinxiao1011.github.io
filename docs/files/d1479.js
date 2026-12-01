/* 第 160 轮 e：摄像头 2 上方灰色环是哪一件？摄像头 1 各子结构分布 */
const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'], protocolTimeout: 900000 });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await new Promise(r => setTimeout(r, 1200));
  const out = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, R = n => +n.toFixed(4);
    const box = { x0: -2.30, x1: -2.05, y0: 2.30, y1: 2.62, z0: -0.12, z1: 0.14 };
    const list = [];
    v.scene.traverse(o => {
      if (!o.isMesh || /^BATCH_/.test(o.name)) return;
      const B = new T.Box3().setFromObject(o), s = B.getSize(new T.Vector3());
      if (B.max.x < box.x0 || B.min.x > box.x1 || B.max.y < box.y0 || B.min.y > box.y1 || B.max.z < box.z0 || B.min.z > box.z1) return;
      list.push({ n: o.name, vis: o.visible, mat: o.material && o.material.name,
        bb: [R(B.min.x), R(B.max.x), R(B.min.y), R(B.max.y), R(B.min.z), R(B.max.z)],
        tri: o.geometry.index ? o.geometry.index.count / 3 : o.geometry.attributes.position.count / 3 });
    });
    // 摄像头 1 的 1562 面按高度分带统计（每 100 mm 一段的三角面数与 x/z 范围）
    const cam = v.scene.getObjectByName('摄像头_黑');
    cam.updateMatrixWorld(true);
    const p = cam.geometry.attributes.position, m = cam.matrixWorld, w = new T.Vector3();
    const bands = {};
    for (let i = 0; i < p.count; i += 3) {
      const a = w.set(p.getX(i), p.getY(i), p.getZ(i)).applyMatrix4(m);
      const k = Math.floor((a.y - 1.65) / 0.15);
      bands[k] = bands[k] || { n: 0, x: [9, -9], z: [9, -9] };
      bands[k].n++;
      bands[k].x[0] = Math.min(bands[k].x[0], a.x); bands[k].x[1] = Math.max(bands[k].x[1], a.x);
      bands[k].z[0] = Math.min(bands[k].z[0], a.z); bands[k].z[1] = Math.max(bands[k].z[1], a.z);
    }
    return { near: list, bands: Object.entries(bands).map(([k, o]) => [k, o.n, o.x.map(R), o.z.map(R)]) };
  });
  console.log(JSON.stringify(out, null, 1));
  await b.close();
})();
