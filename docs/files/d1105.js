const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 600000, args: ['--no-sandbox','--use-angle=d3d11','--enable-gpu'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 600 });
  await pg.goto('http://127.0.0.1:8137/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 1200));
  const out = await pg.evaluate(() => {
    const v = window.__twin, THREE = window.__THREE, L = [];
    const f = n => n.toFixed(5);
    // 盒子局部 bbox
    const box = v.flowAction.box;
    box.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(box.matrixWorld).invert();
    const lb = new THREE.Box3();
    box.traverse(o => {
      if (!o.isMesh) return;
      const g = o.geometry.clone(); g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld));
      g.computeBoundingBox(); lb.union(g.boundingBox);
    });
    L.push('盒局部 bbox  x ' + f(lb.min.x) + '~' + f(lb.max.x) + '  y ' + f(lb.min.y) + '~' + f(lb.max.y) + '  z ' + f(lb.min.z) + '~' + f(lb.max.z));
    // 槽底细表
    const br = v.root.getObjectByName('工作台_工装37');
    const rc = new THREE.Raycaster();
    L.push('槽底（x −0.4039，每 5 mm）:');
    for (let z = 2.60; z <= 2.7751; z += 0.005) {
      rc.set(new THREE.Vector3(-0.4039, 2.60, z), new THREE.Vector3(0, -1, 0));
      const h = rc.intersectObject(br, true);
      L.push('  z ' + f(z) + '  y ' + (h.length ? f(h[0].point.y) : 'miss'));
    }
    return L;
  });
  console.log(out.join('\n'));
  await b.close();
})();
