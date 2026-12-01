/* 第 155 轮：查两条传送带的节点结构（台面04 / 台面09），判断「运输带」是独立件还是整块板 */
const puppeteer = require('puppeteer-core');
const fs = require('fs');

(async () => {
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new',
    args: ['--no-sandbox', '--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'],
    protocolTimeout: 900000,
  });
  const pg = await b.newPage();
  await pg.setViewport({ width: 1600, height: 900 });
  pg.on('console', m => { const t = m.text(); if (/Twin|缺件/.test(t)) console.log('[page]', t); });
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await new Promise(r => setTimeout(r, 1200));

  const out = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, rig = v.deviceRig;
    const inv = rig ? rig.matrixWorld.clone().invert() : new T.Matrix4();
    const R = n => +n.toFixed(4);
    const info = o => {
      const bb = new T.Box3().setFromObject(o);
      const loc = bb.clone().applyMatrix4(inv);      // 设备坐标（掉头前世界系）
      const s = bb.getSize(new T.Vector3()), ls = loc.getSize(new T.Vector3());
      const c = bb.getCenter(new T.Vector3()), lc = loc.getCenter(new T.Vector3());
      return {
        name: o.name, type: o.type, isMesh: !!o.isMesh,
        world: [R(s.x), R(s.y), R(s.z)], wc: [R(c.x), R(c.y), R(c.z)],
        dev: [R(ls.x), R(ls.y), R(ls.z)], dc: [R(lc.x), R(lc.y), R(lc.z)],
        devY: [R(loc.min.y), R(loc.max.y)],
        mat: o.material ? o.material.name : null,
        matType: o.material ? o.material.type : null,
        verts: o.geometry ? o.geometry.attributes.position.count : 0,
        hasUV: !!(o.geometry && o.geometry.attributes.uv),
        noBatch: !!o.userData.noBatch,
        parent: o.parent ? o.parent.name || o.parent.type : null,
        children: o.children.map(k => k.name + ':' + k.type),
      };
    };
    const find = n => (v.root && v.root.getObjectByName(n)) || (v.scene && v.scene.getObjectByName(n));
    const targets = ['工作台_台面04', '工作台_台面09'];
    const res = {};
    for (const t of targets) {
      const o = find(t);
      if (!o) { res[t] = 'MISSING'; continue; }
      const kids = [];
      o.traverse(k => { if (k !== o && (k.isMesh || k.isGroup)) kids.push(info(k)); });
      res[t] = { self: info(o), descendants: kids };
    }
    // 台面附近的同名族（看是否有 "带" "皮带" 之类）
    const fam = [];
    v.scene.traverse(o => {
      if (!o.isMesh || !o.name) return;
      if (!/台面|带|皮带|滚筒|轮/.test(o.name)) return;
      const bb = new T.Box3().setFromObject(o);
      if (bb.isEmpty()) return;
      const lc = bb.getCenter(new T.Vector3()).applyMatrix4(inv);
      const ls = bb.getSize(new T.Vector3());
      if (Math.abs(lc.y - 2.0) > 0.9) return;
      fam.push({ name: o.name, mat: o.material && o.material.name, dev: [R(ls.x), R(ls.y), R(ls.z)], dc: [R(lc.x), R(lc.y), R(lc.z)], v: o.geometry ? o.geometry.attributes.position.count : 0 });
    });
    fam.sort((a, b) => b.dev[0] * b.dev[2] - a.dev[0] * a.dev[2]);
    return { res, fam: fam.slice(0, 40), calls: v.renderer.info.render.calls, tris: v.renderer.info.render.triangles };
  });

  fs.writeFileSync('tools/qa/_scratch/probe155a.json', JSON.stringify(out, null, 1));
  console.log(JSON.stringify(out, null, 1));
  await b.close();
})();
