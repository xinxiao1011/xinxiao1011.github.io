// 下料机械手补件：对"原始零件网格"做顶点入体检测（BATCH 网格包围盒太大，不参与）
const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1000, height: 800 });
  await pg.goto('http://127.0.0.1:8137/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 800));
  const out = await pg.evaluate(async () => {
    const THREE = await import('/lib/three.module.min.js');
    const v = window.__twin; v.scene.updateMatrixWorld(true);
    const SP = 0.00238555;
    const grp = v.unloadArm.group;
    const mine = grp.children.filter(o => o.isMesh);

    // 目标：root 下的原始零件（名字不是 BATCH_），包含已隐藏的
    const targets = [];
    v.root.traverse(o => {
      if (!o.isMesh || /^BATCH_/.test(o.name)) return;
      const bb = new THREE.Box3().setFromObject(o);
      targets.push({ o, bb });
    });

    const rc = new THREE.Raycaster();
    const dir = new THREE.Vector3(1, 0, 0);
    const res = {};
    const samples = [];
    for (const m of mine) {
      const pos = m.geometry.attributes.position;
      const step = Math.max(1, Math.floor(pos.count / 700));
      const vv = new THREE.Vector3();
      const hits = {};
      let n = 0;
      for (let i = 0; i < pos.count; i += step) {
        vv.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld);
        const cand = targets.filter(t => t.bb.containsPoint(vv));
        for (const t of cand) {
          rc.set(vv.clone().addScaledVector(dir, 1e-4), dir);
          const h = rc.intersectObject(t.o, false);
          if (h.length % 2 === 1) { hits[t.o.name] = (hits[t.o.name] || 0) + 1; n++; break; }
        }
      }
      res[m.name] = { sampled: Math.ceil(pos.count / step), hits: n, by: hits };
      if (n) samples.push([m.name, hits]);
    }
    return { res, samples };
  });
  console.log(JSON.stringify(out, null, 1));
  await b.close();
})();
