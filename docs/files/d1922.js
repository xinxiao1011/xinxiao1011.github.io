const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 900 });
  pg.on('pageerror', e => console.log('ERR>', e.message));
  await pg.goto('http://127.0.0.1:8123/tools/qa/stl_view.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 800));
  const d = await pg.evaluate(() => {
    const { scene, cam, renderer, root, THREE } = window.__dbg;
    const childs = root.children.map(c => ({ t: c.type, vis: c.visible, n: c.geometry ? c.geometry.attributes.position.count : null, mat: c.material ? c.material.type : null, fc: c.frustumCulled }));
    const p0 = new THREE.Vector3(0, 0, 0).project(cam);
    return { info: renderer.info.render, sceneKids: scene.children.length, rootKids: root.children.length, childs: childs.slice(0, 4), ndc: [p0.x, p0.y, p0.z].map(v => +v.toFixed(2)), camPos: cam.position.toArray(), maxd: cam.right };
  });
  console.log(JSON.stringify(d, null, 1).slice(0, 1600));
  await b.close();
})();
