/* 第 159 轮 a：盒子台三格 —— 区域内所有 mesh 的名称/材质/颜色/包围盒，找"没染到的面" */
const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'], protocolTimeout: 900000 });
  const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 860 });
  pg.on('console', m => { const t = m.text(); if (t.includes('盒子台')) console.log('LOG ' + t); });
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await new Promise(r => setTimeout(r, 1500));
  const out = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, R = n => +n.toFixed(4);
    // 盒子台区域：x −0.25~0.45, y 1.95~2.30, z −1.45~−1.05
    const X = [-0.30, 0.50], Y = [1.90, 2.35], Z = [-1.50, -1.00];
    const rows = [];
    v.scene.traverse(x => {
      if (!x.isMesh) return;
      const bb = new T.Box3().setFromObject(x);
      const c = bb.getCenter(new T.Vector3());
      if (c.x < X[0] || c.x > X[1] || c.y < Y[0] || c.y > Y[1] || c.z < Z[0] || c.z > Z[1]) return;
      const g = x.geometry, tri = g && (g.index ? g.index.count / 3 : (g.attributes.position ? g.attributes.position.count / 3 : 0));
      rows.push({
        n: x.name, vis: x.visible, tri: Math.round(tri),
        mat: x.material && x.material.name, col: x.material && x.material.color && '#' + x.material.color.getHexString(),
        noBatch: !!x.userData.noBatch,
        x: [R(bb.min.x), R(bb.max.x)], y: [R(bb.min.y), R(bb.max.y)], z: [R(bb.min.z), R(bb.max.z)],
      });
    });
    // 再列出 cassetteBoxKeep 与 FLOW_BOX 的成员
    const keep = (v.cassetteBoxKeep || []).map(m => ({ n: m.name, mat: m.material && m.material.name, col: m.material && m.material.color && '#' + m.material.color.getHexString(), tri: Math.round(m.geometry.index ? m.geometry.index.count / 3 : m.geometry.attributes.position.count / 3) }));
    const fb = v.scene.getObjectByName('FLOW_BOX');
    const fbParts = [];
    if (fb) {
      fb.updateMatrixWorld(true);
      const bb = new T.Box3().setFromObject(fb);
      fbParts.push({ self: fb.name, vis: fb.visible, bb: [R(bb.min.x), R(bb.max.x), R(bb.min.y), R(bb.max.y), R(bb.min.z), R(bb.max.z)] });
      for (const c of fb.children) {
        if (!c.isMesh || !c.geometry) continue;
        const b2 = new T.Box3().setFromObject(c);
        fbParts.push({ n: c.name || '(child)', tri: Math.round(c.geometry.index ? c.geometry.index.count / 3 : c.geometry.attributes.position.count / 3), mat: c.material.name, col: '#' + c.material.color.getHexString(), y: [R(b2.min.y), R(b2.max.y)], x: [R(b2.min.x), R(b2.max.x)], z: [R(b2.min.z), R(b2.max.z)] });
      }
    }
    return { rows, keep, fbParts };
  });
  console.log('=== 区域内 mesh ===');
  out.rows.forEach(r => console.log(JSON.stringify(r)));
  console.log('=== cassetteBoxKeep ===');
  out.keep.forEach(r => console.log(JSON.stringify(r)));
  console.log('=== FLOW_BOX ===');
  out.fbParts.forEach(r => console.log(JSON.stringify(r)));
  await b.close();
})();
