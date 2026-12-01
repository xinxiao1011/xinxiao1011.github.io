const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1500, height: 940 });
  await pg.goto('http://127.0.0.1:8137/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 800));
  const out = await pg.evaluate(async () => {
    const THREE = await import('/lib/three.module.min.js');
    const v = window.__twin; v.scene.updateMatrixWorld(true);
    const g = v.root.getObjectByName('工件_绿块') || v.scene.getObjectByName('工件_绿块');
    const bb = new THREE.Box3().setFromObject(g);
    const near = [];
    v.scene.traverse(o => {
      if (!o.isMesh || o === g) return;
      const b2 = new THREE.Box3().setFromObject(o);
      const c2 = b2.getCenter(new THREE.Vector3());
      const d = c2.distanceTo(bb.getCenter(new THREE.Vector3()));
      const sz = b2.getSize(new THREE.Vector3());
      if (d < 0.35) near.push({ name: o.name, d: +d.toFixed(3), c: [c2.x, c2.y, c2.z].map(n=>+n.toFixed(3)), sz: [sz.x,sz.y,sz.z].map(n=>+n.toFixed(3)), par: o.parent && o.parent.name });
    });
    near.sort((a,b)=>a.d-b.d);
    // 它的祖先链
    const chain = []; let p = g; while (p) { chain.push(p.name + ':' + p.type); p = p.parent; }
    // 悬挂它的是不是 belt 分组？以及 belt chips 位置
    const chips = v.scene.children.filter(o => /BELT_CHIP/.test(o.name)).map(o => ({ n: o.name, c: [o.position.x,o.position.y,o.position.z].map(n=>+n.toFixed(3)) }));
    return {
      found: !!g, name: g && g.name, cn: g && g.userData.cn, chain,
      bb: { min: bb.min.toArray().map(n=>+n.toFixed(3)), max: bb.max.toArray().map(n=>+n.toFixed(3)) },
      mat: g && g.material && { color: g.material.color.getHexString(), name: g.material.name, rough: g.material.roughness, metal: g.material.metalness, type: g.material.type },
      geoType: g && g.geometry && g.geometry.type, attributes: g && g.geometry && Object.keys(g.geometry.attributes),
      near: near.slice(0, 14), chips
    };
  });
  console.log(JSON.stringify(out, null, 1));
  await b.close();
})();
