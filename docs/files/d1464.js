/* 第 159 轮 c：盒子台正确坐标区域全扫描 + 点灰色盒体到底选中谁 */
const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'], protocolTimeout: 900000 });
  const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 800 });
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await new Promise(r => setTimeout(r, 1500));
  const out = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, R = n => +n.toFixed(4);
    const X = [1.13, 1.34], Y = [2.02, 2.22], Z = [-0.20, 0.40];
    const rows = [];
    v.scene.traverse(x => {
      if (!x.isMesh) return;
      const bb = new T.Box3().setFromObject(x);
      const c = bb.getCenter(new T.Vector3());
      if (c.x < X[0] || c.x > X[1] || c.y < Y[0] || c.y > Y[1] || c.z < Z[0] || c.z > Z[1]) return;
      const g = x.geometry;
      rows.push({ n: x.name || '(无名)', vis: x.visible,
        mat: x.material && x.material.name, col: x.material && x.material.color && '#' + x.material.color.getHexString(),
        tri: g ? Math.round(g.index ? g.index.count / 3 : g.attributes.position.count / 3) : 0,
        inMeshes: v.meshes.includes(x), parent: x.parent && x.parent.name,
        x: [R(bb.min.x), R(bb.max.x)], y: [R(bb.min.y), R(bb.max.y)], z: [R(bb.min.z), R(bb.max.z)] });
    });
    // 点灰色盒体：从相机朝盒体侧面打
    const fb = v.scene.getObjectByName('FLOW_BOX');
    const body = fb.children.find(c => c.isMesh && c.geometry && (c.geometry.index ? c.geometry.index.count / 3 : 0) === 64);
    const bb = new T.Box3().setFromObject(body);
    const tgt = new T.Vector3(bb.max.x, (bb.min.y + bb.max.y) / 2, (bb.min.z + bb.max.z) / 2); // 右前侧中部
    const dir = new T.Vector3(0.6, 0.25, 0.75).normalize();
    const rc = new T.Raycaster();
    rc.set(tgt.clone().addScaledVector(dir, 0.8), dir.clone().negate());
    const hits = rc.intersectObjects(v.meshes, false).slice(0, 3)
      .map(h => ({ n: h.object.name || '(无名)', d: R(h.distance), p: [R(h.point.x), R(h.point.y), R(h.point.z)] }));
    const hitsAll = rc.intersectObject(v.scene, true).filter(h => h.object.isMesh && h.object.visible).slice(0, 3)
      .map(h => ({ n: h.object.name || '(无名)', d: R(h.distance), p: [R(h.point.x), R(h.point.y), R(h.point.z)] }));
    return { rows, bodyHit: { inMeshes: v.meshes.includes(body), name: body.name || '(无名)', hits, hitsAll } };
  });
  console.log('=== 区域 mesh ===');
  out.rows.forEach(r => console.log(JSON.stringify(r)));
  console.log('=== 点灰色盒体 ===');
  console.log(JSON.stringify(out.bodyHit, null, 1));
  await b.close();
})();
