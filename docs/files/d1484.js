/* 第 161 轮 a：找「传送带2 上方摄像头的挡板」——枚举摄像头2 上方区域的件 + 正面射线归属 */
const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'], protocolTimeout: 900000 });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await new Promise(r => setTimeout(r, 1200));
  const out = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, R = n => +n.toFixed(4);
    const box = { x0: -2.50, x1: -1.90, y0: 2.45, y1: 2.90, z0: -0.15, z1: 0.16 };
    const list = [];
    v.scene.traverse(o => {
      if (!o.isMesh || /^BATCH_/.test(o.name) || /^KX_/.test(o.name)) return;
      const B = new T.Box3().setFromObject(o);
      if (B.max.x < box.x0 || B.min.x > box.x1 || B.max.y < box.y0 || B.min.y > box.y1 || B.max.z < box.z0 || B.min.z > box.z1) return;
      const sz = B.getSize(new T.Vector3());
      list.push({ n: o.name, vis: o.visible, cn: o.userData.cn || '', mat: o.material && o.material.name,
        sz: [R(sz.x), R(sz.y), R(sz.z)],
        bb: [R(B.min.x), R(B.max.x), R(B.min.y), R(B.max.y), R(B.min.z), R(B.max.z)],
        tri: o.geometry.index ? o.geometry.index.count / 3 : o.geometry.attributes.position.count / 3,
        span: !!o.userData.batchSpan });
    });
    // 正面（+z）水平射线，扫多个高度/横向位置，看首命中是谁
    const rays = [];
    for (const y of [2.47, 2.52, 2.58, 2.60, 2.63, 2.66, 2.70, 2.78, 2.85]) {
      for (const x of [-2.32, -2.18, -2.02]) {
        const rc = new T.Raycaster(new T.Vector3(x, y, 0.60), new T.Vector3(0, 0, -1));
        const h = rc.intersectObjects(v.meshes, false)[0];
        rays.push([R(y), R(x), h ? h.object.name : '-', h ? R(h.point.z) : '']);
      }
    }
    return { list, rays };
  });
  console.log(JSON.stringify(out, null, 1));
  await b.close();
})();
