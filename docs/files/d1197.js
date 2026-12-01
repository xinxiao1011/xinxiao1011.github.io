/* 气缸（杆）横截面轮廓：x 方向 0.5 mm 一列，取该列最上点 */
const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 600000, args: ['--no-sandbox','--use-angle=d3d11','--enable-gpu'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 600 });
  await pg.goto('http://127.0.0.1:8137/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 900));
  const out = await pg.evaluate(() => {
    const v = window.__twin, THREE = window.__THREE, L = [];
    const f = n => (typeof n === 'number' ? n.toFixed(4) : ' miss');
    const cyl = v.root.getObjectByName('工作台_工装32');
    const rc = new THREE.Raycaster();
    const down = new THREE.Vector3(0, -1, 0), up = new THREE.Vector3(0, 1, 0);
    L.push('=== cyl32 顶面轮廓（z 1.80）===');
    for (let x = -0.8980; x <= -0.8719; x += 0.0005) {
      rc.set(new THREE.Vector3(x, 2.30, 1.80), down);
      const h = rc.intersectObject(cyl, true);
      L.push('  x ' + f(x) + '  顶 ' + f(h.length ? h[0].point.y : null));
    }
    L.push('=== cyl32 底面轮廓（z 1.80，向上射）===');
    for (let x = -0.8980; x <= -0.8719; x += 0.002) {
      rc.set(new THREE.Vector3(x, 2.30, 1.80), down);
      const hs = rc.intersectObject(cyl, true);
      const low = hs.length ? hs[hs.length - 1].point.y : null;
      L.push('  x ' + f(x) + '  最低 ' + f(low) + '  命中数 ' + hs.length);
    }
    L.push('=== 沿 z 扫（x −0.885）看杆是否等截面 ===');
    for (let z = 1.70; z <= 2.10; z += 0.02) {
      rc.set(new THREE.Vector3(-0.885, 2.30, z), down);
      const h = rc.intersectObject(cyl, true);
      L.push('  z ' + f(z) + '  顶 ' + f(h.length ? h[0].point.y : null));
    }
    return L;
  });
  console.log(out.join('\n'));
  await b.close();
})();
