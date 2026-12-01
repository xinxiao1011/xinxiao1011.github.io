/* 第 161 轮 d：黑相机 + 蓝挡板 上色后体检与多角度出图 */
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
    const res = { meshes: [], batches: [], picks: [], parts: v.meshes.length };
    for (const n of ['摄像头_黑', '摄像头2_黑', '摄像头2_挡板_蓝']) {
      const o = v.scene.getObjectByName(n);
      if (!o) { res.meshes.push({ n, err: 'missing' }); continue; }
      o.updateMatrixWorld(true);
      const bb = new T.Box3().setFromObject(o), s = bb.getSize(new T.Vector3());
      res.meshes.push({ n, tri: o.geometry.attributes.position.count / 3, vis: o.visible,
        cn: o.userData.cn, parent: o.parent && o.parent.name,
        sz: [R(s.x), R(s.y), R(s.z)],
        bb: [R(bb.min.x), R(bb.max.x), R(bb.min.y), R(bb.max.y), R(bb.min.z), R(bb.max.z)],
        mat: { c: '#' + o.material.color.getHexString(), rough: o.material.roughness, metal: o.material.metalness, env: o.material.envMapIntensity, cc: o.material.clearcoat, name: o.material.name },
        inMeshes: v.meshes.indexOf(o) });
    }
    for (const n of ['BATCH_新_结构铝', 'BATCH_新_深灰件']) {
      const o = v.scene.getObjectByName(n);
      res.batches.push({ n, tris: o.geometry.index.count / 3 });
    }
    // 挡板正面射线：应在 y 2.58~2.63 命中蓝色挡板，不再命中批次/工装49原件
    const rays = [];
    for (const y of [2.50, 2.55, 2.58, 2.60, 2.63, 2.66]) {
      const rc = new T.Raycaster(new T.Vector3(-2.32, y, 0.60), new T.Vector3(0, 0, -1));
      const h = rc.intersectObjects(v.meshes, false)[0];
      rays.push([R(y), h ? h.object.name : '-']);
    }
    res.rays = rays;
    // span 修正检查：随便找 3 个还在批次里的件，按 span 抄出来比 bbox
    const chk = [];
    for (const o of v.meshes) {
      const sp = o.userData && o.userData.batchSpan;
      if (!sp || !sp.batch || sp.batch.name !== 'BATCH_新_深灰件') continue;
      o.updateMatrixWorld(true);
      const bb0 = new T.Box3().setFromObject(o);
      const idx = sp.batch.geometry.index, p = sp.batch.geometry.attributes.position, m = sp.batch.matrixWorld;
      const a = new T.Vector3(); let n = 0; let ok = 0;
      const bb1 = new T.Box3();
      for (let t = 0; t < sp.count; t++) for (let k = 0; k < 3; k++) {
        const vi = idx.getX((sp.tri + t) * 3 + k);
        a.fromBufferAttribute(p, vi).applyMatrix4(m); bb1.expandByPoint(a); n++;
      }
      if (!bb1.isEmpty()) ok = (Math.abs(bb1.min.y - bb0.min.y) < 0.01 && Math.abs(bb1.max.y - bb0.max.y) < 0.01) ? 1 : 0;
      chk.push({ n: o.name, tri: sp.count, tri0: sp.tri, ok });
      if (chk.length >= 4) break;
    }
    res.spanCheck = chk;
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
  await shoot([-2.18, 2.72, 1.15], [-2.18, 2.55, 0.02], 42, 'm1_baffle_front');
  await shoot([-2.70, 2.80, 0.90], [-2.18, 2.55, 0.02], 40, 'm2_baffle_iso');
  await shoot([-2.18, 2.25, 0.85], [-2.18, 2.55, 0.02], 38, 'm3_baffle_low');
  await shoot([-2.18, 3.30, 0.75], [-2.18, 2.55, 0.02], 42, 'm4_baffle_top');
  await shoot([-2.15, 2.75, 1.95], [-0.76, 2.55, 0.95], 38, 'm5_cam1_iso');
  await shoot([-2.55, 2.42, 0.60], [-2.18, 2.47, 0.01], 30, 'm6_cam2_iso');
  await b.close();
})();
