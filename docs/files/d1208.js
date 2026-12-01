// 盒子台三格位精确几何：台面件清单 + 空格处射线扫描
const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1000, height: 800 });
  await pg.goto('http://127.0.0.1:8137/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 700));
  const out = await pg.evaluate(async () => {
    const THREE = await import('/lib/three.module.min.js');
    const v = window.__twin; v.scene.updateMatrixWorld(true);
    const SP = 0.00238555;
    // 盒子台范围
    const base = v.root.getObjectByName('工作台_工装03');
    const bb = new THREE.Box3().setFromObject(base);
    // 台面上方的件（挡块/凸台）
    const onTop = [];
    v.root.traverse(o => {
      if (!o.isMesh || o === base) return;
      const b2 = new THREE.Box3().setFromObject(o);
      if (b2.min.y < bb.max.y - 0.02) return;                    // 不在台面之上
      if (b2.max.x < bb.min.x || b2.min.x > bb.max.x) return;
      if (b2.max.z < bb.min.z || b2.min.z > bb.max.z) return;
      onTop.push({ n: o.name, min: b2.min.toArray().map(x => +x.toFixed(4)), max: b2.max.toArray().map(x => +x.toFixed(4)),
        mm: b2.getSize(new THREE.Vector3()).toArray().map(x => Math.round(x / SP)) });
    });
    onTop.sort((a, c) => a.min.x - c.min.x);

    // 沿 x 扫描（z 固定在凸台中心线），看每个 x 处台面之上的最高点
    const rc = new THREE.Raycaster();
    const down = new THREE.Vector3(0, -1, 0);
    const scanX = [];
    for (let x = 0.20; x <= 0.40; x += 0.01) {
      rc.set(new THREE.Vector3(x, 2.60, -1.2356), down);
      const hits = rc.intersectObject(v.root, true).filter(h => h.object.visible);
      scanX.push({ x: +x.toFixed(3), y: hits.length ? +hits[0].point.y.toFixed(4) : null, hit: hits.length ? hits[0].object.name : null });
    }
    // 沿 z 扫描（x 固定在空格中心 0.3004）
    const scanZ = [];
    for (let z = -1.42; z <= -1.10; z += 0.01) {
      rc.set(new THREE.Vector3(0.3004, 2.60, z), down);
      const hits = rc.intersectObject(v.root, true).filter(h => h.object.visible);
      scanZ.push({ z: +z.toFixed(3), y: hits.length ? +hits[0].point.y.toFixed(4) : null, hit: hits.length ? hits[0].object.name : null });
    }
    return { table: { min: bb.min.toArray().map(x => +x.toFixed(4)), max: bb.max.toArray().map(x => +x.toFixed(4)) }, onTop, scanX, scanZ };
  });
  console.log(JSON.stringify(out, null, 1));
  await b.close();
})();
