// 在三个"格位坐标"处放彩色小方块，验证坐标是否真的落在格位上
const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1400, height: 950 });
  await pg.goto('http://127.0.0.1:8137/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 700));
  const out = await pg.evaluate(async () => {
    const THREE = await import('/lib/three.module.min.js');
    const v = window.__twin;
    v.labelLayer.style.display = 'none';
    const mk = (x, z, hex) => {
      const g = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 0.03),
        new THREE.MeshBasicMaterial({ color: hex }));
      g.position.set(x, 2.20, z);
      v.scene.add(g);
      return g;
    };
    mk(-0.0802, -1.2356, 0xff0000);   // 红 = 格位1（凸台142）
    mk(0.1107, -1.2356, 0x00ff00);    // 绿 = 格位2（凸台143）
    mk(0.3004, -1.2356, 0x0088ff);    // 蓝 = 格位3（空格）
    // 盒子保持原材质
    v.camera.position.set(0.102, 2.70, -1.86);
    v.controls.target.set(0.102, 2.17, -1.268);
    v.camera.updateMatrixWorld(true); v.camera.updateProjectionMatrix(); v.controls.update();
    v.scene.updateMatrixWorld(true);
    v.renderer.render(v.scene, v.camera);
    return { boxes: (v.cassetteBox || []).map(m => {
      const bb = new THREE.Box3().setFromObject(m); const c = bb.getCenter(new THREE.Vector3());
      return { n: m.name, c: c.toArray().map(x => +x.toFixed(3)) };
    }) };
  });
  console.log(JSON.stringify(out));
  await new Promise(r => setTimeout(r, 300));
  await pg.screenshot({ path: 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin/_checks/slot_markers.png' });
  await b.close();
})();
