// 给盒子台三格位关键件染色，确定各自位置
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
    const paint = (n, hex) => {
      const o = v.root.getObjectByName(n);
      if (!o) return null;
      o.visible = true;
      o.material = new THREE.MeshStandardMaterial({ color: hex, roughness: 0.6, metalness: 0.05, emissive: hex, emissiveIntensity: 0.15 });
      const bb = new THREE.Box3().setFromObject(o);
      const c = bb.getCenter(new THREE.Vector3());
      return { n, c: [c.x, c.y, c.z].map(x => +x.toFixed(3)), mm: bb.getSize(new THREE.Vector3()).toArray().map(x => Math.round(x / 0.00238555)) };
    };
    const res = [];
    res.push(paint('工作台_工装142', 0xff2222));   // 红
    res.push(paint('工作台_工装143', 0x22dd44));   // 绿
    res.push(paint('工作台_工装94',  0x2266ff));   // 蓝
    res.push(paint('工作台_工装87',  0xffaa00));   // 橙
    res.push(paint('工作台_工装95',  0xaa22ff));   // 紫
    for (const m of (v.cassetteBox || [])) m.material = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5, metalness: 0.05 });
    v.camera.position.set(0.36, 2.78, -0.72);
    v.controls.target.set(0.10, 2.16, -1.26);
    v.camera.updateMatrixWorld(true); v.camera.updateProjectionMatrix(); v.controls.update();
    v.scene.updateMatrixWorld(true);
    v.renderer.render(v.scene, v.camera);
    return res;
  });
  console.log(JSON.stringify(out, null, 1));
  await new Promise(r => setTimeout(r, 300));
  await pg.screenshot({ path: 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin/_checks/slots_marked.png' });
  await b.close();
})();
