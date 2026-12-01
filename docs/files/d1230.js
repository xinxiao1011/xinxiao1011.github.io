// 三色灯 vs 芯片台（工作台_台面01）高度体检
const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 900 });
  await pg.goto('http://127.0.0.1:8137/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 800));
  const out = await pg.evaluate(async () => {
    const THREE = await import('/lib/three.module.min.js');
    const v = window.__twin; v.root.updateMatrixWorld(true);
    const SP = 0.00238555;
    const pick = (re) => {
      const rows = [];
      v.root.traverse(o => {
        if (!o.isMesh) return;
        if (!re.test(o.name)) return;
        const bb = new THREE.Box3().setFromObject(o);
        const c = bb.getCenter(new THREE.Vector3()), sz = bb.getSize(new THREE.Vector3());
        const chain = []; let p = o; while (p && chain.length < 6) { chain.push(p.name || p.type); p = p.parent; }
        rows.push({ n: o.name, cn: o.userData && o.userData.cn,
          y: [+bb.min.y.toFixed(4), +bb.max.y.toFixed(4)],
          mm: [sz.x, sz.y, sz.z].map(n => Math.round(n / SP)),
          c: [c.x, c.y, c.z].map(n => +n.toFixed(3)),
          col: o.material && o.material.color ? o.material.color.getHexString() : null,
          chain });
      });
      return rows;
    };
    return {
      tower: pick(/三色灯/),
      table: pick(/台面01|芯片台/),
      labels: v.labels.map(L => ({ t: L.spec.text, tag: L.spec.tag, node: L.spec.node }))
    };
  });
  console.log(JSON.stringify(out, null, 1));
  await b.close();
})();
