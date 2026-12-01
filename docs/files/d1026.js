// 盒子顶点入体检测（对原始零件网格，不含 BATCH_）
const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
  await pg.goto('http://127.0.0.1:8137/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 800));
  const out = await pg.evaluate(async () => {
    const THREE = await import('/lib/three.module.min.js');
    const v = window.__twin; v.scene.updateMatrixWorld(true);
    const mine = v.cassetteBox || [];
    const myIds = new Set(mine.map(o => o.id));
    const targets = [];
    v.root.traverse(o => {
      if (!o.isMesh || /^BATCH_/.test(o.name) || myIds.has(o.id)) return;
      const bb = new THREE.Box3().setFromObject(o);
      targets.push({ o, bb });
    });
    const rc = new THREE.Raycaster();
    const dir = new THREE.Vector3(1, 0, 0);
    const res = {};
    for (const m of mine) {
      const pos = m.geometry.attributes.position;
      const step = Math.max(1, Math.floor(pos.count / 1500));
      const vv = new THREE.Vector3();
      const hits = {};
      let n = 0;
      for (let i = 0; i < pos.count; i += step) {
        vv.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld);
        for (const t of targets) {
          if (!t.bb.containsPoint(vv)) continue;
          rc.set(vv.clone().addScaledVector(dir, 1e-4), dir);
          const h = rc.intersectObject(t.o, false);
          if (h.length % 2 === 1) { hits[t.o.name] = (hits[t.o.name] || 0) + 1; n++; break; }
        }
      }
      res[m.name] = { sampled: Math.ceil(pos.count / step), inside: n, by: hits };
    }
    return res;
  });
  console.log(JSON.stringify(out, null, 1));
  await b.close();
})();
