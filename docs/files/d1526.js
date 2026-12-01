/* 第 163 轮 s：检查新芯片几何有效性 + 渲染诊断 */
const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'], protocolTimeout: 900000 });
  const pg = await b.newPage(); await pg.setViewport({ width: 1600, height: 900 });
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await new Promise(r => setTimeout(r, 1800));
  const info = await pg.evaluate(() => {
    const v = window.__twin;
    const THREE = window.__THREE;
    const out = {};
    for (const n of ['芯片台_空行芯片1_基板', '芯片台_空行芯片1_顶盖']) {
      const o = v.root.getObjectByName(n);
      if (!o) { out[n] = 'MISSING'; continue; }
      const g = o.geometry;
      const pos = g.attributes.position;
      let nan = 0, inf = 0;
      for (let i=0;i<pos.count;i++){ const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i); if(!isFinite(x)||!isFinite(y)||!isFinite(z)) nan++; }
      out[n] = { verts: pos.count, tris: (g.index?g.index.count:pos.count)/3, nan,
        hasNormal: !!g.attributes.normal, hasUv: !!g.attributes.uv,
        matrixWorld: o.matrixWorld.elements.slice(12,15).map(x=>+x.toFixed(5)),
        frustumCulled: o.frustumCulled, renderOrder: o.renderOrder, castShadow: o.castShadow,
        materialSide: o.material.side };
      // 世界 bbox
      g.computeBoundingBox();
      const bb = new THREE.Box3().setFromObject(o);
      out[n].bbox = { min: bb.min.toArray().map(x=>+x.toFixed(5)), max: bb.max.toArray().map(x=>+x.toFixed(5)) };
    }
    // 检查新芯片与现有芯片是否有 z-fighting 或重叠
    return out;
  });
  console.log(JSON.stringify(info, null, 2));
  await b.close();
})();
