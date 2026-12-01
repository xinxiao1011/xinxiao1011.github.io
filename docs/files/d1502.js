/* 第 162 轮 l：加热台拾取验证 + 渲染指标统计 + 叠面残留严格检查 */
const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'], protocolTimeout: 900000 });
  const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 860 });
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await new Promise(r => setTimeout(r, 1800));
  const out = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, R = n => +n.toFixed(4);
    const res = {};
    // ① 渲染指标（同第 159 轮口径：renderer.info）
    res.calls = v.renderer.info.render.calls;
    res.tris = v.renderer.info.render.triangles;
    res.textures = v.renderer.info.memory.textures;
    res.parts = v.meshes.length;
    // ② 拾取：对机身 + 顶板各做一次点选（用 v.select 或直接看 meshes 里是否有）
    const body = v.scene.getObjectByName('加热台_机身');
    const top = v.scene.getObjectByName('加热台_顶板');
    res.bodyInPick = v.meshes.includes(body);
    res.topInPick = v.meshes.includes(top);
    res.bodyColor = '#' + body.material.color.getHexString();
    res.topColor = '#' + top.material.color.getHexString();
    // ③ 叠面残留：BATCH_新_深灰件 里是否还残留工装72 包围盒内顶点
    const batch = v.scene.getObjectByName('BATCH_新_深灰件');
    const bb = new T.Box3().setFromObject(body).expandByObject(top);
    const bpos = batch.geometry.attributes.position;
    let inside = 0;
    for (let i = 0; i < bpos.count; i++) {
      const x = bpos.getX(i), y = bpos.getY(i), z = bpos.getZ(i);
      if (x > bb.min.x - 0.001 && x < bb.max.x + 0.001 && y > bb.min.y - 0.001 && y < bb.max.y + 0.001 && z > bb.min.z - 0.001 && z < bb.max.z + 0.001) inside++;
    }
    res.batchInsideVerts = inside;
    // ④ 用真实射线点机身正面（走 v.meshes，同用户点选路径）
    //    机身 z −0.6716~−0.3843，正面在 z≈−0.384；从 +z 远处朝 −z 打向正面中心
    const ray = new T.Raycaster();
    const center = new T.Vector3(-0.412, 1.75, 0.30);
    const dir = new T.Vector3(0, 0, -1);
    ray.set(center, dir);
    ray.far = 1.2;
    const hits = ray.intersectObjects(v.meshes, false);
    res.pickFirst = hits.length ? hits[0].object.name : 'none';
    res.pickDist = hits.length ? R(hits[0].distance) : -1;
    // 顶板点选：从 +y 上方朝 −y 打向盘面中心
    const ray2 = new T.Raycaster();
    ray2.set(new T.Vector3(-0.412, 2.30, -0.528), new T.Vector3(0, -1, 0));
    ray2.far = 0.6;
    const hits2 = ray2.intersectObjects(v.meshes, false);
    res.pickTopFirst = hits2.length ? hits2[0].object.name : 'none';
    res.pickTopDist = hits2.length ? R(hits2[0].distance) : -1;
    // 机身侧面点选：从 −x 远处朝 +x 打向机身左侧面（x −0.5561）
    const ray3 = new T.Raycaster();
    ray3.set(new T.Vector3(-1.20, 1.75, -0.528), new T.Vector3(1, 0, 0));
    ray3.far = 1.0;
    const hits3 = ray3.intersectObjects(v.meshes, false);
    res.pickSideFirst = hits3.length ? hits3[0].object.name : 'none';
    res.pickSideDist = hits3.length ? R(hits3[0].distance) : -1;
    return res;
  });
  console.log(JSON.stringify(out, null, 1));
  await b.close();
})();
