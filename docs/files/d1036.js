/* 成品桥1 末端周边零件：找挡块/端板/成品仓 */
const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 600000, args: ['--no-sandbox','--use-angle=d3d11','--enable-gpu'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1600, height: 960 });
  await pg.goto('http://127.0.0.1:8137/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 1800));
  const out = await pg.evaluate(() => {
    const v = window.__twin, THREE = window.__THREE, L = [];
    const f = n => typeof n === 'number' ? n.toFixed(4) : n;
    const bbOf = o => new THREE.Box3().setFromObject(o);
    L.push('=== 区域内的件：x -0.60~-0.25, z 2.60~3.00, y 1.8~2.6 ===');
    v.root.traverse(o => {
      if (!o.isMesh || !o.geometry) return;
      const bb = bbOf(o);
      if (bb.max.x < -0.62 || bb.min.x > -0.22) return;
      if (bb.max.z < 2.55 || bb.min.z > 3.05) return;
      if (bb.max.y < 1.75 || bb.min.y > 2.7) return;
      L.push('  ' + (o.name || '?') + '  x ' + f(bb.min.x) + '~' + f(bb.max.x) + ' y ' + f(bb.min.y) + '~' + f(bb.max.y) + ' z ' + f(bb.min.z) + '~' + f(bb.max.z));
    });
    L.push('=== 工装37 全件分解（按 mesh 名）===');
    const br = v.root.getObjectByName('工作台_工装37');
    if (br) br.traverse(o => {
      if (!o.isMesh) return;
      const bb = bbOf(o);
      L.push('  ' + (o.name || '?') + '  x ' + f(bb.min.x) + '~' + f(bb.max.x) + ' y ' + f(bb.min.y) + '~' + f(bb.max.y) + ' z ' + f(bb.min.z) + '~' + f(bb.max.z));
    });
    L.push('=== 标签（含成品桥）===');
    v.root.traverse(o => { if (o.name && /成品|桥/.test(o.name)) L.push('  ' + o.name); });
    return L;
  });
  console.log(out.join('\n'));
  await b.close();
})();
