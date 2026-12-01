/* 第 156 轮 a：盒子台那六个件到底是哪些节点 —— 列名/包围盒/材质/可见性，并拍一张用户角度的图 */
const puppeteer = require('puppeteer-core');
const fs = require('fs');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'], protocolTimeout: 900000 });
  const pg = await b.newPage(); await pg.setViewport({ width: 1500, height: 900 });
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await new Promise(r => setTimeout(r, 1500));

  const data = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, rig = v.deviceRig;
    const inv = rig ? rig.matrixWorld.clone().invert() : new T.Matrix4();
    const R = n => +n.toFixed(4);
    const rows = [];
    const re = /盒子|工装0?3$|工装142|工装143|FLOW_BOX|149|140/;
    v.scene.traverse(o => {
      if (!o.isMesh) return;
      if (!re.test(o.name || '')) return;
      let p = o; let vis = true;
      while (p) { if (!p.visible) { vis = false; break; } p = p.parent; }
      const bb = new T.Box3().setFromObject(o);
      const c = bb.getCenter(new T.Vector3());
      rows.push({
        name: o.name,
        cn: (o.userData && o.userData.cn) || '',
        visible: vis,
        mat: o.material && o.material.name,
        color: o.material && o.material.color ? '#' + o.material.color.getHexString() : '',
        noBatch: !!o.userData.noBatch,
        bbox: [R(bb.min.x), R(bb.min.y), R(bb.min.z), R(bb.max.x), R(bb.max.y), R(bb.max.z)],
        loc: [R(c.x), R(c.y), R(c.z)],
        tris: o.geometry.index ? o.geometry.index.count / 3 : (o.geometry.attributes.position.count / 3 | 0),
      });
    });
    // 部件树里 cn 含「第一格 / 第二格」的
    const tree = v.meshes.filter(m => /格盒子/.test((m.userData && m.userData.cn) || '')).map(m => ({
      name: m.name, cn: m.userData.cn, mat: m.material && m.material.name,
      color: m.material && m.material.color ? '#' + m.material.color.getHexString() : '',
    }));
    return { rows, tree, parts: v.meshes.length };
  });
  fs.writeFileSync('tools/qa/_scratch/probe156a.json', JSON.stringify(data, null, 1));
  console.log('rows', data.rows.length, 'tree', JSON.stringify(data.tree));

  const shoot = async (pos, tgt, fov, name) => {
    await pg.evaluate(({ pos, tgt, fov }) => {
      const v = window.__twin, T = window.__THREE, rig = v.deviceRig;
      const W = a => { const p = new T.Vector3(a[0], a[1], a[2]); return rig ? rig.localToWorld(p) : p; };
      v._autoFrame = false; v.controls.enabled = false;
      v.camera.fov = fov; v.camera.updateProjectionMatrix();
      v.camera.position.copy(W(pos)); v.controls.target.copy(W(tgt));
      v.camera.lookAt(v.controls.target); v.controls.update(); v.camera.updateMatrixWorld(true);
      const lb = document.querySelector('.lb-layer'); if (lb) lb.style.display = 'none';
      v.renderer.render(v.scene, v.camera);
    }, { pos, tgt, fov });
    await new Promise(r => setTimeout(r, 400));
    await pg.screenshot({ path: 'tools/qa/_scratch/round156/' + name + '.png' });
  };
  fs.mkdirSync('tools/qa/_scratch/round156', { recursive: true });
  await shoot([0.95, 2.60, -1.72], [0.11, 2.10, -1.236], 34, 'a1_cassette_iso');
  await shoot([0.11, 2.95, -1.05], [0.11, 2.10, -1.236], 30, 'a2_cassette_top');
  await b.close();
})();
