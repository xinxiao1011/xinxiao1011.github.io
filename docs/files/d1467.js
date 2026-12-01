/* 第 159 轮 f：盒子旁边那些白色竖板到底是谁（隐藏 工装03 做 A/B） */
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const DIR = 'tools/qa/_scratch/round159';
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'], protocolTimeout: 900000 });
  const pg = await b.newPage(); await pg.setViewport({ width: 1400, height: 880 });
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await new Promise(r => setTimeout(r, 1600));
  const shot = async (name) => {
    await pg.evaluate(() => {
      const v = window.__twin;
      v._autoFrame = false; v.controls.enabled = false;
      v.camera.fov = 30; v.camera.updateProjectionMatrix();
      v.camera.position.set(0.88, 2.30, 0.62);
      v.controls.target.set(1.235, 2.10, 0.02);
      v.camera.lookAt(v.controls.target); v.controls.update(); v.camera.updateMatrixWorld(true);
      const lb = document.querySelector('.lb-layer'); if (lb) lb.style.display = 'none';
      v.renderer.render(v.scene, v.camera);
    });
    await new Promise(r => setTimeout(r, 400));
    await pg.screenshot({ path: DIR + '/' + name + '.png' });
  };
  await shot('f1_all');
  // 隐藏 工装03 与补底板，再看白板是否消失
  const gone = await pg.evaluate(() => {
    const v = window.__twin;
    const o = v.scene.getObjectByName('工作台_工装03');
    o.visible = false;
    ['补_盒台底板_second', '补_盒台底板_third'].forEach(n => { const m = v.scene.getObjectByName(n); if (m) m.visible = false; });
    return true;
  });
  await shot('f2_no_plate');
  // 用射线在"白板"位置打一下，看命中谁（还原后）
  const hit = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, R = n => +n.toFixed(4);
    const o = v.scene.getObjectByName('工作台_工装03'); o.visible = true;
    v.scene.updateMatrixWorld(true);
    // 屏幕像素 (约 450, 300) → NDC → 射线
    const pt = new T.Vector2((450 / 1400) * 2 - 1, -((300 / 880) * 2 - 1));
    const rc = new T.Raycaster();
    rc.setFromCamera(pt, v.camera);
    const hs = rc.intersectObject(v.scene, true).filter(h => h.object.isMesh && h.object.visible).slice(0, 4)
      .map(h => ({ n: h.object.name || '(无名)', d: R(h.distance), p: [R(h.point.x), R(h.point.y), R(h.point.z)], col: h.object.material && h.object.material.color && '#' + h.object.material.color.getHexString() }));
    return hs;
  });
  console.log('HIT@(450,300) ' + JSON.stringify(hit, null, 1));
  await b.close();
})();
