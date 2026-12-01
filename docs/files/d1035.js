/* 成品桥1（工装37）全长剖面 + 末端挡块取证 */
const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 600000, args: ['--no-sandbox','--use-angle=d3d11','--enable-gpu'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1600, height: 960 });
  await pg.goto('http://127.0.0.1:8137/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 1800));
  const out = await pg.evaluate(() => {
    const v = window.__twin, THREE = window.__THREE, L = [];
    const f = n => typeof n === 'number' ? n.toFixed(4) : n;
    const bridge = v.root.getObjectByName('工作台_工装37');
    if (!bridge) return ['工装37 未找到'];
    const rc = new THREE.Raycaster();
    const down = new THREE.Vector3(0, -1, 0);
    const hitY = (x, z) => {
      rc.set(new THREE.Vector3(x, 3.0, z), down);
      const hs = rc.intersectObject(bridge, true);
      return hs.length ? hs[0].point.y : null;
    };
    const hitZ = (x, y, z0, dir) => {
      rc.set(new THREE.Vector3(x, y, z0), new THREE.Vector3(0, 0, dir));
      const hs = rc.intersectObject(bridge, true);
      return hs.length ? hs[0].point.z : null;
    };
    const hitX = (x0, y, z, dir) => {
      rc.set(new THREE.Vector3(x0, y, z), new THREE.Vector3(dir, 0, 0));
      const hs = rc.intersectObject(bridge, true);
      return hs.length ? hs[0].point.x : null;
    };

    L.push('=== 中线 x=-0.4039 槽底高度（每 25 mm）===');
    for (let z = 2.27; z <= 2.80; z += 0.025) {
      const y = hitY(-0.4039, z);
      L.push('z ' + f(z) + '  y ' + (y === null ? 'MISS' : f(y)));
    }
    L.push('=== 侧壁内面（在槽底上方 30 mm 处沿 x 射线）===');
    for (let z = 2.30; z <= 2.78; z += 0.05) {
      const y = hitY(-0.4039, z);
      if (y === null) { L.push('z ' + f(z) + '  MISS'); continue; }
      const xl = hitX(-0.4039, y + 0.03, z, -1);
      const xr = hitX(-0.4039, y + 0.03, z, 1);
      L.push('z ' + f(z) + '  左内壁 ' + (xl === null ? '-' : f(xl)) + '  右内壁 ' + (xr === null ? '-' : f(xr)));
    }
    L.push('=== 末端挡块（沿 +z 射线）===');
    for (const y of [2.00, 2.02, 2.04, 2.06, 2.08]) {
      const z = hitZ(-0.4039, y, 2.55, 1);
      L.push('y ' + f(y) + ' → 挡块内面 z ' + (z === null ? 'MISS' : f(z)));
    }
    // 末端顶部：沿 z 扫描找表面高度突变
    L.push('=== 末端 z 2.70~2.79 逐 10 mm ===');
    for (let z = 2.70; z <= 2.79; z += 0.01) {
      L.push('z ' + f(z) + '  y ' + f(hitY(-0.4039, z)));
    }
    L.push('=== 工装37 bbox ===');
    const bb = new THREE.Box3().setFromObject(bridge);
    L.push('x ' + f(bb.min.x) + '~' + f(bb.max.x) + ' y ' + f(bb.min.y) + '~' + f(bb.max.y) + ' z ' + f(bb.min.z) + '~' + f(bb.max.z));
    // 盒盖 / 盒尺寸
    L.push('=== 盒 ===');
    const box = v.flowAction && v.flowAction.box;
    if (box) { const bb2 = new THREE.Box3().setFromObject(box); L.push('box bbox x ' + f(bb2.min.x) + '~' + f(bb2.max.x) + ' y ' + f(bb2.min.y) + '~' + f(bb2.max.y) + ' z ' + f(bb2.min.z) + '~' + f(bb2.max.z)); }
    return L;
  });
  console.log(out.join('\n'));
  await b.close();
})();
