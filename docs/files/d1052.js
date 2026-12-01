/* 生成成品桥1 槽底高度表（5 mm 步长，直接输出 JS 数组） */
const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 600000, args: ['--no-sandbox','--use-angle=d3d11','--enable-gpu'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 600 });
  await pg.goto('http://127.0.0.1:8137/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  const rows = await pg.evaluate(() => {
    const v = window.__twin, THREE = window.__THREE;
    const br = v.root.getObjectByName('工作台_工装37');
    const rc = new THREE.Raycaster();
    const out = [];
    for (let i = 0; i * 0.005 <= 0.4927 + 1e-9; i++) {
      const z = 2.2727 + i * 0.005;
      rc.set(new THREE.Vector3(-0.4039, 2.60, z), new THREE.Vector3(0, -1, 0));
      const h = rc.intersectObject(br, true);
      if (h.length) out.push([+z.toFixed(4), +h[0].point.y.toFixed(5)]);
    }
    return out;
  });
  // 只保留 10 mm 点 + 末段，输出成 JS
  const keep = rows.filter((r, i) => i % 2 === 0 || r[0] >= 2.735);
  console.log(JSON.stringify(keep));
  await b.close();
})();
