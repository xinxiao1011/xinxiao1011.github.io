/* 第 157 轮 g：上白后体检 + 出图 */
const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'], protocolTimeout: 900000 });
  const pg = await b.newPage(); await pg.setViewport({ width: 1500, height: 900 });
  const errs = [];
  pg.on('pageerror', e => errs.push(e.message));
  pg.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await new Promise(r => setTimeout(r, 1600));
  const info = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, R = n => +n.toFixed(4);
    const pick = n => {
      const o = v.scene.getObjectByName(n); if (!o) return { n, missing: true };
      const bb = new T.Box3().setFromObject(o);
      return { n, vis: o.visible, mat: o.material && o.material.name, color: o.material && o.material.color && '#' + o.material.color.getHexString(), top: R(bb.max.y), noBatch: !!(o.userData && o.userData.noBatch) };
    };
    return {
      calls: v.renderer.info.render.calls, tris: v.renderer.info.render.triangles,
      textures: v.renderer.info.memory.textures, parts: v.meshes.length,
      items: ['工作台_工装02','工作台_工装03','工作台_工装142','工作台_工装143','BATCH_新_深灰件'].map(pick),
    };
  });
  console.log(JSON.stringify({ ...info, errs }, null, 1));
  const shoot = async (pos, tgt, fov, name, labels) => {
    await pg.evaluate(({ pos, tgt, fov, labels }) => {
      const v = window.__twin;
      v._autoFrame = false; v.controls.enabled = false;
      v.camera.fov = fov; v.camera.updateProjectionMatrix();
      v.camera.position.set(pos[0], pos[1], pos[2]);
      v.controls.target.set(tgt[0], tgt[1], tgt[2]);
      v.camera.lookAt(v.controls.target); v.controls.update(); v.camera.updateMatrixWorld(true);
      const lb = document.querySelector('.lb-layer'); if (lb) lb.style.display = labels ? '' : 'none';
      v.renderer.render(v.scene, v.camera);
    }, { pos, tgt, fov, labels: !!labels });
    await new Promise(r => setTimeout(r, 450));
    await pg.screenshot({ path: 'tools/qa/_scratch/round157/' + name + '.png' });
  };
  await shoot([2.30, 2.75, 1.55], [1.45, 2.05, 0.05], 38, 'g1_iso', false);
  await shoot([1.35, 3.30, 1.25], [1.45, 2.05, 0.05], 34, 'g2_top', false);
  await shoot([1.60, 2.55, 1.05], [1.55, 2.05, 0.05], 34, 'g3_close', false);
  await shoot([2.30, 2.75, 1.55], [1.45, 2.05, 0.05], 38, 'g4_iso_labels', true);
  await b.close();
})();
