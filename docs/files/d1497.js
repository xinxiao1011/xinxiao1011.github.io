/* 第 162 轮 g：看加热台 870 面在批次局部坐标下的 y 值域（重新加载，用 batchSpan 前先手动找）
   注意：paintHotPlate 已把 span 删了。这里直接从原件几何读世界坐标 + 从批次读对应顶点。
   简单方案：直接检查 BATCH_新_深灰件 顶点 y 值域，以及 DEVICE_RIG 的 matrixWorld */
const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'], protocolTimeout: 900000 });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await new Promise(r => setTimeout(r, 1200));
  const out = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, R = n => +n.toFixed(4);
    const rig = v.scene.getObjectByName('DEVICE_RIG');
    rig.updateMatrixWorld(true);
    const rigM = rig.matrixWorld.clone();
    // DEVICE_RIG 的 matrixWorld（含位置/旋转）
    const e = new T.Euler().setFromRotationMatrix(rigM);
    const res = {
      rigPos: [R(rigM.elements[12]), R(rigM.elements[13]), R(rigM.elements[14])],
      rigEuler: [R(e.x), R(e.y), R(e.z)],
    };
    // 原件几何世界坐标 y 范围（已知 1.6502~1.9366）
    const o = v.scene.getObjectByName('工作台_工装72');
    if (o) {
      o.updateMatrixWorld(true);
      const bb = new T.Box3().setFromObject(o);
      res.origWorldY = [R(bb.min.y), R(bb.max.y)];
      // 把原件中心用 rig 逆矩阵变换，看局部坐标 y
      const c = bb.getCenter(new T.Vector3());
      const inv = rigM.clone().invert();
      const lc = c.applyMatrix4(inv);
      res.origCenterLocal = [R(lc.x), R(lc.y), R(lc.z)];
    }
    // 加热台_机身 的 matrix 与 batch.matrix 关系
    const m = v.scene.getObjectByName('加热台_机身');
    if (m) {
      res.bodyMatrix = Array.from(m.matrix.elements).map(R);
      res.bodyParent = m.parent.name;
    }
    return res;
  });
  console.log(JSON.stringify(out, null, 1));
  await b.close();
})();
