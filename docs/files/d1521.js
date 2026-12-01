/* 第 163 轮 n：验证新芯片放置 + 截图 */
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const DIR = 'tools/qa/_scratch/round163';
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'], protocolTimeout: 900000 });
  const pg = await b.newPage(); await pg.setViewport({ width: 1600, height: 900 });
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await new Promise(r => setTimeout(r, 1800));
  const info = await pg.evaluate(() => {
    const v = window.__twin;
    const THREE = window.__THREE;
    const out = [];
    v.root.traverse(o => {
      if (o.name && o.name.startsWith('芯片台_空行芯片')) {
        const bb = new THREE.Box3().setFromObject(o);
        out.push({ name: o.name, isMesh: o.isMesh, center: bb.getCenter(new THREE.Vector3()).toArray().map(x=>+x.toFixed(5)), bbox: { min: bb.min.toArray().map(x=>+x.toFixed(5)), max: bb.max.toArray().map(x=>+x.toFixed(5)) } });
      }
    });
    return out;
  });
  console.log('新芯片对象：');
  console.log(JSON.stringify(info, null, 2));
  // 截图
  const snap = async (n) => { await new Promise(r => setTimeout(r, 400)); await pg.screenshot({ path: DIR + '/' + n + '.png' }); console.log('shot', n); };
  const shoot = async (pos, tgt, fov, name) => {
    await pg.evaluate(({ pos, tgt, fov }) => {
      const v = window.__twin;
      v._autoFrame = false; v.controls.enabled = false;
      v.camera.fov = fov; v.camera.updateProjectionMatrix();
      v.camera.position.set(pos[0], pos[1], pos[2]);
      v.controls.target.set(tgt[0], tgt[1], tgt[2]);
      v.camera.lookAt(v.controls.target); v.controls.update(); v.camera.updateMatrixWorld(true);
      const lb = document.querySelector('.lb-layer'); if (lb) lb.style.display = 'none';
      v.renderer.render(v.scene, v.camera);
    }, { pos, tgt, fov });
    await snap(name);
  };
  const C = [2.09, 2.38, 0.11];
  await shoot([2.09, 2.95, 0.11], C, 20, 'V1_俯视');
  await shoot([1.55, 2.55, 0.6], C, 26, 'V2_斜视前');
  await shoot([2.65, 2.55, -0.45], C, 26, 'V3_斜视后');
  await shoot([2.09, 2.42, 1.0], C, 22, 'V4_正对');
  await b.close();
})();
