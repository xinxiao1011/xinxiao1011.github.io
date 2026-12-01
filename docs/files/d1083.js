/* 工装63 附近零件 + 三根气缸几何取证 */
const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 900000, args: ['--no-sandbox','--use-angle=d3d11','--enable-gpu'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1400, height: 900 });
  await pg.goto('http://127.0.0.1:8137/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 1500));
  const out = await pg.evaluate(() => {
    const v = window.__twin, THREE = window.__THREE, L = [];
    const f = n => typeof n === 'number' ? n.toFixed(4) : String(n);
    const bbOf = o => new THREE.Box3().setFromObject(o);
    for (const nm of ['工作台_工装63', '工作台_工装57', '工作台_工装32', '工作台_工装31', '工作台_工装33']) {
      const o = v.root.getObjectByName(nm);
      if (!o) { L.push(nm + ' 未找到'); continue; }
      const bb = bbOf(o);
      const sz = bb.getSize(new THREE.Vector3());
      let tri = 0; o.traverse(m => { if (m.isMesh && m.geometry) tri += (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3; });
      L.push(nm + '  bb x ' + f(bb.min.x) + '~' + f(bb.max.x) + '  y ' + f(bb.min.y) + '~' + f(bb.max.y) + '  z ' + f(bb.min.z) + '~' + f(bb.max.z) + '  size ' + f(sz.x) + '×' + f(sz.y) + '×' + f(sz.z) + '  tri ' + tri);
    }
    L.push('=== 工装63 附近（y 1.6~2.9, z 1.2~2.4）===');
    const seen = [];
    v.root.traverse(o => {
      if (!o.isMesh || !o.geometry) return;
      const bb = bbOf(o);
      if (bb.max.y < 1.6 || bb.min.y > 2.95) return;
      if (bb.min.z > 2.5 || bb.max.z < 1.1) return;
      seen.push({ n: o.name || '?', bb });
    });
    seen.sort((a, b2) => b2.bb.max.y - a.bb.max.y);
    for (const s of seen.slice(0, 60)) {
      L.push('  ' + s.n.padEnd(28) + ' x ' + f(s.bb.min.x) + '~' + f(s.bb.max.x) + '  y ' + f(s.bb.min.y) + '~' + f(s.bb.max.y) + '  z ' + f(s.bb.min.z) + '~' + f(s.bb.max.z));
    }
    return L;
  });
  console.log(out.join('\n'));
  await b.close();
})();
