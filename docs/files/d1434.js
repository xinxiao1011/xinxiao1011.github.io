/* 第 156 轮 g：上色后的盒子台 —— 出图（等距 / 俯视 / 用户视角）+ 体检 */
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
    const v = window.__twin, T = window.__THREE;
    const R = n => +n.toFixed(4);
    const get = n => v.scene.getObjectByName(n);
    const pick = n => {
      const o = get(n); if (!o) return null;
      const bb = new T.Box3().setFromObject(o);
      return { name: n, vis: o.visible, mat: o.material && (o.material.name || ''), color: o.material && o.material.color ? '#' + o.material.color.getHexString() : '', y: [R(bb.min.y), R(bb.max.y)] };
    };
    return {
      calls: v.renderer.info.render.calls, tris: v.renderer.info.render.triangles,
      textures: v.renderer.info.memory.textures, parts: v.meshes.length,
      items: ['工作台_工装03','工作台_工装142','工作台_工装143','补_盒台盒子_first_盒体','补_盒台盒子_first_盒盖','补_盒台盒子_second_盒体','补_盒台盒子_second_盒盖'].map(pick),
    };
  });
  console.log(JSON.stringify({ ...info, errs }, null, 1));
  const shoot = async (pos, tgt, fov, name, labels) => {
    await pg.evaluate(({ pos, tgt, fov, labels }) => {
      const v = window.__twin, T = window.__THREE, rig = v.deviceRig;
      const W = a => { const p = new T.Vector3(a[0], a[1], a[2]); return rig ? rig.localToWorld(p) : p; };
      v._autoFrame = false; v.controls.enabled = false;
      v.camera.fov = fov; v.camera.updateProjectionMatrix();
      v.camera.position.copy(W(pos)); v.controls.target.copy(W(tgt));
      v.camera.lookAt(v.controls.target); v.controls.update(); v.camera.updateMatrixWorld(true);
      const lb = document.querySelector('.lb-layer'); if (lb) lb.style.display = labels ? '' : 'none';
      v.renderer.render(v.scene, v.camera);
    }, { pos, tgt, fov, labels: !!labels });
    await new Promise(r => setTimeout(r, 450));
    await pg.screenshot({ path: 'tools/qa/_scratch/round156/' + name + '.png' });
  };
  await shoot([0.95, 2.60, -1.72], [0.11, 2.10, -1.236], 34, 'g1_iso', false);
  await shoot([0.11, 2.62, -0.95], [0.11, 2.15, -1.236], 30, 'g2_top', false);
  await shoot([0.60, 2.34, -1.66], [0.11, 2.12, -1.236], 40, 'g3_close', false);
  await b.close();
})();
