/* 第 154 轮 · 滑桥 53/54 现状探查：材质 / 合批归属 / 包围盒 / 父级链 */
const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new',
    args: ['--no-sandbox', '--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'],
    protocolTimeout: 900000,
  });
  const pg = await b.newPage();
  await pg.setViewport({ width: 1440, height: 900 });
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await new Promise(r => setTimeout(r, 1500));

  const o = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE;
    const names = ['工作台_工装53', '工作台_工装54'];
    const sec = (m) => {
      const chain = []; let p = m;
      while (p) { chain.push(p.name || p.type); p = p.parent; }
      const bb = new T.Box3().setFromObject(m);
      const sz = bb.getSize(new T.Vector3());
      const c = bb.getCenter(new T.Vector3());
      const mat = m.material;
      return {
        name: m.name, type: m.type, visible: m.visible,
        verts: m.geometry.attributes.position.count,
        idx: m.geometry.index ? m.geometry.index.count : 0,
        hasUV: !!m.geometry.attributes.uv,
        mat: mat ? {
          name: mat.name, type: mat.type,
          color: mat.color ? '#' + mat.color.getHexString() : null,
          rough: mat.roughness, metal: mat.metalness,
          emissive: mat.emissive ? '#' + mat.emissive.getHexString() : null,
        } : null,
        noBatch: !!m.userData.noBatch,
        inMeshes: v.meshes.indexOf(m),
        chain,
        size: [+sz.x.toFixed(4), +sz.y.toFixed(4), +sz.z.toFixed(4)],
        center: [+c.x.toFixed(4), +c.y.toFixed(4), +c.z.toFixed(4)],
      };
    };
    const rows = names.map(n => {
      const m = v.scene.getObjectByName(n);
      return m ? sec(m) : { name: n, missing: true };
    });
    // 同尺寸搜索：找出场景里所有 0.5 米量级、与滑桥尺寸接近的件（防止还有第二组）
    const like = [];
    v.scene.traverse(x => {
      if (!x.isMesh || !x.visible) return;
      const bb = new T.Box3().setFromObject(x); const sz = bb.getSize(new T.Vector3());
      if (Math.abs(sz.y - 0.437) < 0.06 && Math.abs(sz.z - 0.172) < 0.06 && sz.x > 0.3 && sz.x < 0.9) {
        like.push(x.name + ' ' + x.material.name + ' ' + [sz.x, sz.y, sz.z].map(n => n.toFixed(3)).join('×'));
      }
    });
    return { rows, like, batchCount: v.batches.length, calls: v.renderer.info.render.calls };
  });
  console.log(JSON.stringify(o, null, 1));

  // 拍一张当前状态（默认取景 + 对准滑桥）
  await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE;
    v._autoFrame = false; v.controls.enabled = false;
    const m = v.scene.getObjectByName('工作台_工装53');
    const bb = new T.Box3().setFromObject(m); const c = bb.getCenter(new T.Vector3());
    const dist = 1.9, dir = new T.Vector3(-0.55, 0.34, 0.76).normalize();
    v.camera.position.copy(c).addScaledVector(dir, dist);
    v.controls.target.copy(c); v.camera.lookAt(c);
    v.controls.update();
    v.camera.updateMatrixWorld(true);
    if (v.visionPanel) v.visionPanel.render && v.visionPanel.render();
    v.renderer.render(v.scene, v.camera);
  });
  await new Promise(r => setTimeout(r, 600));
  await pg.screenshot({ path: 'tools/qa/_scratch/round154/a1_before.png' });
  await b.close();
})();
