// 检查下料机械手周围可用空间：从上往下打射线找台面高度，并列出会与拟建体积冲突的件
const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 900 });
  await pg.goto('http://127.0.0.1:8137/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 700));
  const out = await pg.evaluate(async () => {
    const THREE = await import('/lib/three.module.min.js');
    const v = window.__twin; v.scene.updateMatrixWorld(true);
    const rc = new THREE.Raycaster();
    const down = new THREE.Vector3(0, -1, 0);
    const heights = [];
    for (const x of [0.66, 0.75, 0.85, 0.95, 1.02, 1.10, 1.18]) {
      for (const z of [2.05, 2.177, 2.30]) {
        rc.set(new THREE.Vector3(x, 3.2, z), down);
        const hits = rc.intersectObject(v.scene, true).filter(h => h.object.visible);
        heights.push({ x, z, y: hits.length ? +hits[0].point.y.toFixed(3) : null, hit: hits.length ? hits[0].object.name : null });
      }
    }
    // 可能与拟建体积冲突的件（上臂 y 2.49~2.60 / 滑台 x 1.00~1.14, y 2.14~2.50）
    const boxes = [
      { n: 'ARM', b: new THREE.Box3(new THREE.Vector3(0.60, 2.49, 2.10), new THREE.Vector3(1.10, 2.62, 2.26)) },
      { n: 'SLIDE', b: new THREE.Box3(new THREE.Vector3(0.99, 2.12, 2.08), new THREE.Vector3(1.16, 2.50, 2.28)) },
      { n: 'TUBES', b: new THREE.Box3(new THREE.Vector3(0.78, 2.10, 2.02), new THREE.Vector3(1.16, 2.52, 2.12)) },
    ];
    const clash = [];
    v.root.traverse(o => {
      if (!o.isMesh) return;
      const bb = new THREE.Box3().setFromObject(o);
      for (const B of boxes) if (bb.intersectsBox(B.b)) clash.push({ box: B.n, n: o.name, mm: bb.getSize(new THREE.Vector3()).toArray().map(n => Math.round(n / 0.00238555)) });
    });
    return { heights, clash };
  });
  console.log(JSON.stringify(out, null, 1));
  await b.close();
})();
