/* 第 155 轮 x：采黑色带面在画面上的实际 RGB（判断是否读成黑） */
const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'], protocolTimeout: 900000 });
  const pg = await b.newPage(); await pg.setViewport({ width: 1600, height: 900 });
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await new Promise(r => setTimeout(r, 1200));
  const res = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, rig = v.deviceRig;
    const W = a => { const p = new T.Vector3(a[0], a[1], a[2]); return rig ? rig.localToWorld(p) : p; };
    v._autoFrame = false; v.controls.enabled = false;
    v.camera.fov = 34; v.camera.updateProjectionMatrix();
    v.camera.position.copy(W([0.914, 2.42, 0.30]));
    v.controls.target.copy(W([0.914, 2.00, 0.95]));
    v.camera.lookAt(v.controls.target); v.controls.update(); v.camera.updateMatrixWorld(true);
    v.renderer.render(v.scene, v.camera);
    const gl = v.renderer.domElement;
    const cv = document.createElement('canvas'); cv.width = gl.width; cv.height = gl.height;
    const ctx = cv.getContext('2d'); ctx.drawImage(gl, 0, 0);
    // 带面在画面中央附近：采样 40×40 区块均值
    const sample = (x, y) => {
      const d = ctx.getImageData(x - 20, y - 20, 40, 40).data;
      let r = 0, g = 0, b2 = 0;
      for (let i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; b2 += d[i + 2]; }
      const n = d.length / 4;
      return [Math.round(r / n), Math.round(g / n), Math.round(b2 / n)];
    };
    const w = gl.width, h = gl.height;
    return { size: [w, h], mid: sample(Math.round(w * 0.5), Math.round(h * 0.62)), hi: sample(Math.round(w * 0.42), Math.round(h * 0.4)) };
  });
  console.log(JSON.stringify(res));
  await b.close();
})();
