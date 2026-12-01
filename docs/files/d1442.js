/* 第 157 轮 a：工装01/02/03 现状（bbox / 材质 / 颜色 / 批次） + 三块台板周边件 */
const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'], protocolTimeout: 900000 });
  const pg = await b.newPage(); await pg.setViewport({ width: 1400, height: 900 });
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await new Promise(r => setTimeout(r, 1200));
  const out = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE;
    const R = n => +n.toFixed(4);
    const rows = [];
    v.scene.traverse(o => {
      const nm = (o.name || '') + '';
      if (!/工装0[123]$/.test(nm) && !/工装0[123]/.test(nm)) return;
      if (rows.find(r => r.name === nm)) return;
      const bb = new T.Box3().setFromObject(o);
      const c = bb.getCenter(new T.Vector3());
      rows.push({
        name: nm, type: o.type, visible: o.visible,
        parent: o.parent && o.parent.name,
        bbox: [R(bb.min.x), R(bb.min.y), R(bb.min.z), R(bb.max.x), R(bb.max.y), R(bb.max.z)],
        size: [R(bb.max.x - bb.min.x), R(bb.max.y - bb.min.y), R(bb.max.z - bb.min.z)],
        center: [R(c.x), R(c.y), R(c.z)],
        mat: o.material && (o.material.name || ('#' + (o.material.color ? o.material.color.getHexString() : ''))),
        color: o.material && o.material.color ? '#' + o.material.color.getHexString() : '',
        metal: o.material ? o.material.metalness : null,
        rough: o.material ? o.material.roughness : null,
        noBatch: !!(o.userData && o.userData.noBatch),
        tris: o.geometry && o.geometry.index ? Math.round(o.geometry.index.count / 3) : (o.geometry ? Math.round(o.geometry.attributes.position.count / 3) : 0),
      });
    });
    const names = v.meshes ? v.meshes.map(m => m.name) : [];
    return { rows, meshCount: names.length, has02: names.filter(n => /工装02/.test(n)), calls: v.renderer.info.render.calls, tris: v.renderer.info.render.triangles };
  });
  console.log(JSON.stringify(out, null, 1));
  await b.close();
})();
