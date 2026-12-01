/* 第 159 轮 h：指标口径（同第 157/158 轮）+ 真实点选测试 */
const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'], protocolTimeout: 900000 });
  const pg = await b.newPage(); await pg.setViewport({ width: 1500, height: 900 });
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await new Promise(r => setTimeout(r, 1600));
  const info = await pg.evaluate(() => {
    const v = window.__twin;
    return { calls: v.renderer.info.render.calls, tris: v.renderer.info.render.triangles,
      textures: v.renderer.info.memory.textures, parts: v.meshes.length };
  });
  console.log('INFO ' + JSON.stringify(info));
  // 真实像素点选：把相机摆到用户机位，点绿盒正面中部，看选中谁
  const pick = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, R = n => +n.toFixed(4);
    v._autoFrame = false; v.controls.enabled = false;
    v.camera.fov = 30; v.camera.updateProjectionMatrix();
    v.camera.position.set(0.88, 2.30, 0.62);
    v.controls.target.set(1.235, 2.10, 0.02);
    v.camera.lookAt(v.controls.target); v.controls.update(); v.camera.updateMatrixWorld(true);
    // 红盒盒体中心 → 投影到屏幕
    const red = v.scene.getObjectByName('流程盒_盒体');
    const bb = new T.Box3().setFromObject(red);
    const p = new T.Vector3(bb.max.x, (bb.min.y + bb.max.y) / 2, (bb.max.z + bb.min.z) / 2).project(v.camera);
    const px = (p.x + 1) / 2 * window.innerWidth, py = (1 - p.y) / 2 * window.innerHeight;
    const rc = new T.Raycaster();
    const pt = new T.Vector2((px / window.innerWidth) * 2 - 1, -((py / window.innerHeight) * 2 - 1));
    rc.setFromCamera(pt, v.camera);
    const hit = rc.intersectObjects(v.meshes, false)[0];
    return { px: Math.round(px), py: Math.round(py), hit: hit && hit.object.name, mat: hit && hit.object.material.name,
      col: hit && hit.object.material.color && '#' + hit.object.material.color.getHexString() };
  });
  console.log('PICK ' + JSON.stringify(pick));
  await b.close();
})();
