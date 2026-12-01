/* 第 156 轮 f：静止状态下第三格的盒子是谁（FLOW_BOX / FLOW_LID 在哪、可见吗、材质是什么） */
const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'], protocolTimeout: 900000 });
  const pg = await b.newPage(); await pg.setViewport({ width: 1000, height: 700 });
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await new Promise(r => setTimeout(r, 1500));
  const out = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE;
    const R = n => +n.toFixed(4);
    const rows = [];
    const dump = (rootName) => {
      const g = v.scene.getObjectByName(rootName);
      if (!g) { rows.push({ rootName, missing: true }); return; }
      const bb = new T.Box3().setFromObject(g);
      const c = bb.getCenter(new T.Vector3());
      rows.push({ rootName, visible: g.visible, parent: g.parent && g.parent.name,
        bbox: [R(bb.min.x), R(bb.min.y), R(bb.min.z), R(bb.max.x), R(bb.max.y), R(bb.max.z)],
        center: [R(c.x), R(c.y), R(c.z)],
        kids: g.children.map(k => ({ n: k.name, vis: k.visible, mat: k.material && (k.material.name || '#' + k.material.color.getHexString()), tris: k.geometry && k.geometry.index ? k.geometry.index.count / 3 : 0 })) });
    };
    ['FLOW_BOX', 'FLOW_LID'].forEach(dump);
    // 142/143 是否也在 batch 里（用 batch 三角面在格位的高度分布判断）
    return rows;
  });
  console.log(JSON.stringify(out, null, 1));
  await b.close();
})();
