// 下料机械手补件：与既有件的包围盒相交体检（快速定位可疑穿模）
const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 900 });
  await pg.goto('http://127.0.0.1:8137/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 800));
  const out = await pg.evaluate(async () => {
    const THREE = await import('/lib/three.module.min.js');
    const v = window.__twin; v.scene.updateMatrixWorld(true);
    const SP = 0.00238555;
    const grp = v.unloadArm.group;
    const valve = v.dispenseValve && v.dispenseValve.group;
    const mine = grp.children.filter(o => o.isMesh);
    const pairs = [];
    v.scene.traverse(o => {
      if (!o.isMesh || !o.visible) return;
      if (grp.getObjectById(o.id) || (valve && valve.getObjectById(o.id))) return;
      const b1 = new THREE.Box3().setFromObject(o);
      if (b1.max.y < 1.9 || b1.min.y > 2.9) return;
      for (const m of mine) {
        const b2 = new THREE.Box3().setFromObject(m);
        if (!b1.intersectsBox(b2)) continue;
        const inter = b1.clone().intersect(b2);
        const s = inter.getSize(new THREE.Vector3());
        const vol = s.x * s.y * s.z;
        if (vol <= 0) continue;
        pairs.push({ mine: m.name, target: o.name,
          ov: [s.x, s.y, s.z].map(n => Math.round(n / SP)),
          c: [inter.getCenter(new THREE.Vector3()).x, inter.getCenter(new THREE.Vector3()).y, inter.getCenter(new THREE.Vector3()).z].map(n => +n.toFixed(3)) });
      }
    });
    pairs.sort((a, b) => (b.ov[0] * b.ov[1] * b.ov[2]) - (a.ov[0] * a.ov[1] * a.ov[2]));
    return { n: pairs.length, pairs: pairs.slice(0, 25) };
  });
  console.log(JSON.stringify(out, null, 1));
  await b.close();
})();
