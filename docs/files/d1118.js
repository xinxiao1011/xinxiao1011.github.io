// 扫描场景里所有偏绿色的网格：名字 / 颜色 / 世界包围盒 / 位置
const puppeteer = require('puppeteer-core');
const OUT = process.argv[2] || 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin/_checks/green.png';
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1500, height: 940 });
  await pg.goto('http://127.0.0.1:8137/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 800));
  const out = await pg.evaluate(async () => {
    const THREE = await import('/lib/three.module.min.js');
    const v = window.__twin; v.scene.updateMatrixWorld(true);
    const rows = [];
    v.scene.traverse(o => {
      if (!o.isMesh || !o.geometry) return;
      const ms = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of ms) {
        if (!m || !m.color) continue;
        const c = m.color; // linear-space; convert to sRGB-ish
        const r = Math.round(255 * Math.pow(c.r, 1 / 2.2)), g = Math.round(255 * Math.pow(c.g, 1 / 2.2)), bl = Math.round(255 * Math.pow(c.b, 1 / 2.2));
        const isGreen = g > 90 && g > r * 1.35 && g > bl * 1.2;
        if (!isGreen) continue;
        const bb = new THREE.Box3().setFromObject(o);
        const ctr = bb.getCenter(new THREE.Vector3()), sz = bb.getSize(new THREE.Vector3());
        rows.push({ name: o.name, rgb: [r, g, bl], cn: o.userData && o.userData.cn,
          c: [ctr.x, ctr.y, ctr.z].map(n => +n.toFixed(3)),
          sz: [sz.x, sz.y, sz.z].map(n => +n.toFixed(3)),
          tris: o.geometry.index ? o.geometry.index.count / 3 : (o.geometry.attributes.position ? o.geometry.attributes.position.count / 3 : 0),
          parent: o.parent && o.parent.name, vis: o.visible });
      }
    });
    return rows;
  });
  console.log(JSON.stringify(out, null, 1));
  await b.close();
})();
