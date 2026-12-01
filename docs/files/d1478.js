/* 第 160 轮 d：上黑后体检（日志 / 面数 / 叠面 / 拾取） + 近景出图 */
const puppeteer = require('puppeteer-core');
const DIR = 'tools/qa/_scratch/round160';
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'], protocolTimeout: 900000 });
  const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 860 });
  pg.on('console', m => { const t = m.text(); if (t.includes('[Twin]')) console.log('LOG ' + t); });
  pg.on('pageerror', e => console.log('PAGEERROR ' + e.message));
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await new Promise(r => setTimeout(r, 1500));
  const out = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, R = n => +n.toFixed(4);
    const res = { meshes: [], picks: [], batches: [] };
    for (const n of ['摄像头_黑', '摄像头2_黑']) {
      const o = v.scene.getObjectByName(n);
      if (!o) { res.meshes.push({ n, err: 'missing' }); continue; }
      o.updateMatrixWorld(true);
      const bb = new T.Box3().setFromObject(o);
      res.meshes.push({ n, tri: o.geometry.attributes.position.count / 3, uv: !!o.geometry.attributes.uv,
        vis: o.visible, parent: o.parent && o.parent.name,
        bb: [R(bb.min.x), R(bb.max.x), R(bb.min.y), R(bb.max.y), R(bb.min.z), R(bb.max.z)],
        mat: { c: '#' + o.material.color.getHexString(), rough: o.material.roughness, metal: o.material.metalness,
               env: o.material.envMapIntensity, cc: o.material.clearcoat },
        inMeshes: v.meshes.indexOf(o) });
    }
    for (const n of ['BATCH_新_结构铝', 'BATCH_新_深灰件']) {
      const o = v.scene.getObjectByName(n);
      res.batches.push({ n, tris: o.geometry.index.count / 3 });
    }
    const shots = [
      { from: [-0.76, 2.60, 2.30], to: [-0.76, 2.60, 0.96], tag: 'cam1' },
      { from: [-2.18, 2.47, 0.80], to: [-2.18, 2.47, 0.01], tag: 'cam2' },
    ];
    for (const s of shots) {
      const rc = new T.Raycaster(new T.Vector3(...s.from), new T.Vector3(...s.to).sub(new T.Vector3(...s.from)).normalize());
      res.picks.push({ tag: s.tag, hits: rc.intersectObjects(v.meshes, false).slice(0, 3)
        .map(h => ({ n: h.object.name, d: R(h.distance), vis: h.object.visible, cn: h.object.userData.cn || '' })) });
    }
    res.parts = v.meshes.length;
    return res;
  });
  console.log(JSON.stringify(out, null, 1));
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
    await new Promise(r => setTimeout(r, 500));
    await pg.screenshot({ path: DIR + '/' + name + '.png' });
  };
  await shoot([-2.15, 2.75, 1.95], [-0.76, 2.55, 0.95], 38, 'd1_cam1_iso');
  await shoot([-0.10, 2.40, 1.95], [-0.76, 2.62, 0.95], 38, 'd2_cam1_front');
  await shoot([-2.55, 2.42, 0.60], [-2.18, 2.47, 0.01], 30, 'd3_cam2_iso');
  await shoot([-2.18, 2.20, 0.62], [-2.18, 2.47, 0.01], 30, 'd4_cam2_front');
  await shoot([-0.76, 3.55, 2.30], [-0.76, 2.75, 0.95], 38, 'd5_cam1_top');
  await b.close();
})();
