/* 成品桥1 末端 30mm 精细高度图 + 端面 */
const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 600000, args: ['--no-sandbox','--use-angle=d3d11','--enable-gpu'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 800 });
  await pg.goto('http://127.0.0.1:8137/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 1500));
  const out = await pg.evaluate(() => {
    const v = window.__twin, THREE = window.__THREE, L = [];
    const f = n => typeof n === 'number' ? n.toFixed(4) : String(n);
    const br = v.root.getObjectByName('工作台_工装37');
    const rc = new THREE.Raycaster();
    const down = new THREE.Vector3(0, -1, 0);
    const hitY = (x, z) => { rc.set(new THREE.Vector3(x, 3.0, z), down); const h = rc.intersectObject(br, true); return h.length ? h[0].point.y : null; };
    L.push('=== 末端高度图（行 z，列 x）===');
    const xs = [-0.49, -0.4755, -0.46, -0.42, -0.4039, -0.38, -0.35, -0.3323, -0.315];
    L.push('z\\x     ' + xs.map(x => f(x).padStart(8)).join(''));
    for (let z = 2.72; z <= 2.7801; z += 0.005) {
      L.push(f(z).padStart(6) + '  ' + xs.map(x => { const y = hitY(x, z); return (y === null ? '   miss' : f(y).padStart(8)); }).join(''));
    }
    L.push('=== 沿 +z 射线找端面（多高度）===');
    for (const y of [1.93, 1.95, 1.98, 2.00, 2.02, 2.03]) {
      rc.set(new THREE.Vector3(-0.4039, y, 2.60), new THREE.Vector3(0, 0, 1));
      const h = rc.intersectObject(br, true);
      L.push('y ' + f(y) + ' → ' + (h.length ? 'z ' + f(h[0].point.z) + ' (face n=' + h[0].face.normal.toArray().map(n=>f(n)).join(',') + ')' : '无'));
    }
    L.push('=== 沿 -z 射线（从槽外看端面）===');
    for (const y of [1.93, 1.95, 1.98, 2.00, 2.02]) {
      rc.set(new THREE.Vector3(-0.4039, y, 2.90), new THREE.Vector3(0, 0, -1));
      const h = rc.intersectObject(br, true);
      L.push('y ' + f(y) + ' → ' + (h.length ? 'z ' + f(h[0].point.z) + ' (n=' + h[0].face.normal.toArray().map(n=>f(n)).join(',') + ')' : '无'));
    }
    return L;
  });
  console.log(out.join('\n'));
  await b.close();
})();
