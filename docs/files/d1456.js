/* 第 158 轮 f：三件白件（斜台 105 / 物件台 02 / 底板 03）同框取色，验证同一桶漆的观感一致 */
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const DIR = 'tools/qa/_scratch/round158';
if (!fs.existsSync(DIR)) fs.mkdirSync(DIR, { recursive: true });
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'], protocolTimeout: 900000 });
  const pg = await b.newPage(); await pg.setViewport({ width: 1400, height: 820 });
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await new Promise(r => setTimeout(r, 1500));
  const out = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, R = n => +n.toFixed(4);
    v._autoFrame = false; v.controls.enabled = false;
    v.camera.fov = 42; v.camera.updateProjectionMatrix();
    const pos = [-0.05, 3.35, 1.95], tgt = [0.75, 2.05, 0.15];
    v.camera.position.set(...pos); v.controls.target.set(...tgt);
    v.camera.lookAt(v.controls.target); v.controls.update(); v.camera.updateMatrixWorld(true);
    const lb = document.querySelector('.lb-layer'); if (lb) lb.style.display = 'none';
    v.renderer.render(v.scene, v.camera);
    // 取样：每件从正上方竖直向下打，取命中点投影后的像素
    const cv = document.createElement('canvas');
    cv.width = v.renderer.domElement.width; cv.height = v.renderer.domElement.height;
    const ctx = cv.getContext('2d');
    ctx.drawImage(v.renderer.domElement, 0, 0);
    const rc = new T.Raycaster();
    const res = {};
    for (const nm of ['工作台_工装105', '工作台_工装02', '工作台_工装03']) {
      const o = v.scene.getObjectByName(nm);
      if (!o) { res[nm] = 'missing'; continue; }
      const bb = new T.Box3().setFromObject(o);
      const c = bb.getCenter(new T.Vector3());
      rc.set(new T.Vector3(c.x, bb.max.y + 0.3, c.z), new T.Vector3(0, -1, 0));
      const h = rc.intersectObject(o, false)[0];
      if (!h) { res[nm] = 'nohit'; continue; }
      const w = h.point.clone().project(v.camera);
      const px = Math.round((w.x + 1) / 2 * cv.width), py = Math.round((1 - w.y) / 2 * cv.height);
      const d = ctx.getImageData(px, py, 1, 1).data;
      res[nm] = { rgb: [d[0], d[1], d[2]], onscreen: px >= 0 && px < cv.width && py >= 0 && py < cv.height };
    }
    return res;
  });
  console.log('SAMPLE ' + JSON.stringify(out));
  await new Promise(r => setTimeout(r, 450));
  await pg.screenshot({ path: DIR + '/f1_three_whites.png' });
  await b.close();
})();
