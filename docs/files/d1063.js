// 在空格中心竖直打射线，列出所有命中面（含合批后隐藏的原始件）
const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
  await pg.goto('http://127.0.0.1:8137/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 700));
  const out = await pg.evaluate(async () => {
    const THREE = await import('/lib/three.module.min.js');
    const v = window.__twin; v.scene.updateMatrixWorld(true);
    const rc = new THREE.Raycaster();
    const probe = (x, z) => {
      rc.set(new THREE.Vector3(x, 3.2, z), new THREE.Vector3(0, -1, 0));
      const hits = rc.intersectObjects(v.meshes, false);
      return hits.slice(0, 8).map(h => ({ y: +h.point.y.toFixed(4), n: h.object.name, vis: h.object.visible }));
    };
    return {
      at030: probe(0.3004, -1.2356),
      at011: probe(0.1107, -1.2356),
      atM08: probe(-0.0802, -1.2356),
      boxBB: (v.cassetteBox || []).map(m => {
        const bb = new THREE.Box3().setFromObject(m);
        return { n: m.name, y: [+bb.min.y.toFixed(4), +bb.max.y.toFixed(4)] };
      }),
    };
  });
  console.log(JSON.stringify(out, null, 1));
  await b.close();
})();
