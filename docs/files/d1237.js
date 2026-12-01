// 下料机械手区域：列出立柱附近所有网格的名字/尺寸/位置，判断已有哪些件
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
    const col = v.root.getObjectByName('工作台_工装34');
    const bb0 = new THREE.Box3().setFromObject(col);
    const c0 = bb0.getCenter(new THREE.Vector3());
    const rows = [];
    v.root.traverse(o => {
      if (!o.isMesh) return;
      const bb = new THREE.Box3().setFromObject(o);
      const c = bb.getCenter(new THREE.Vector3()), sz = bb.getSize(new THREE.Vector3());
      if (c.distanceTo(c0) > 0.45) return;
      rows.push({ n: o.name, c: [c.x, c.y, c.z].map(n => +n.toFixed(3)), sz: [sz.x, sz.y, sz.z].map(n => +n.toFixed(3)),
        real: [sz.x, sz.y, sz.z].map(n => Math.round(n / 0.00238555)), vis: o.visible,
        col: o.material && o.material.color ? o.material.color.getHexString() : null });
    });
    rows.sort((a, b) => b.c[1] - a.c[1]);
    return { colBB: { min: bb0.min.toArray().map(n => +n.toFixed(3)), max: bb0.max.toArray().map(n => +n.toFixed(3)) },
      colSizeMM: bb0.getSize(new THREE.Vector3()).toArray().map(n => Math.round(n / 0.00238555)),
      rows };
  });
  console.log(JSON.stringify(out, null, 1));
  await b.close();
})();
