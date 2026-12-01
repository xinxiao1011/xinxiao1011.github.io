// 盒子台（工作台_工装03）顶面结构 + 附近件
const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 900 });
  await pg.goto('http://127.0.0.1:8137/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 800));
  const out = await pg.evaluate(async () => {
    const THREE = await import('/lib/three.module.min.js');
    const v = window.__twin; v.scene.updateMatrixWorld(true);
    const SP = 0.00238555;
    const info = (o) => {
      const bb = new THREE.Box3().setFromObject(o);
      const c = bb.getCenter(new THREE.Vector3()), sz = bb.getSize(new THREE.Vector3());
      return { n: o.name || o.type, cn: o.userData && o.userData.cn,
        min: bb.min.toArray().map(x => +x.toFixed(4)), max: bb.max.toArray().map(x => +x.toFixed(4)),
        c: [c.x, c.y, c.z].map(x => +x.toFixed(4)),
        mm: [sz.x, sz.y, sz.z].map(x => Math.round(x / SP)) };
    };
    const base = v.root.getObjectByName('工作台_工装03');
    const bb0 = new THREE.Box3().setFromObject(base);
    const c0 = bb0.getCenter(new THREE.Vector3());
    const near = [];
    v.root.traverse(o => {
      if (!o.isMesh) return;
      const bb = new THREE.Box3().setFromObject(o);
      const c = bb.getCenter(new THREE.Vector3());
      if (c.distanceTo(c0) > 0.6) return;
      near.push(info(o));
    });
    near.sort((a, b) => b.c[1] - a.c[1] || a.c[0] - b.c[0]);
    // 流程盒子
    let fa = null;
    try {
      const a = v.flowAction;
      if (a && a.box && a.box.isObject3D) {
        fa = { vis: a.box.visible, pos: a.box.position.toArray().map(x => +x.toFixed(3)) };
        fa = Object.assign(fa, info(a.box));
      }
    } catch (e) { fa = { err: String(e) }; }
    // 传送带结构
    const belt = v.belt ? { keys: Object.keys(v.belt), chips: (v.belt.chips || []).length } : null;
    // 传送带循环料块（名字 工作台_工装149 / 140）
    const chips = [];
    for (const n of ['工作台_工装149', '工作台_工装140']) {
      const o = v.root.getObjectByName(n); if (o) chips.push(Object.assign({ hidden: !o.visible }, info(o)));
    }
    return { base: info(base), near, fa, belt, chips };
  });
  console.log(JSON.stringify(out, null, 1));
  await b.close();
})();
