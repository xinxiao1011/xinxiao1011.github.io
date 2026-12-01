/* 横梁槽在 x = −0.6245 处的真实截面（竖直 + 水平两种射线交叉验证） */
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
    const beam = v.root.getObjectByName('工作台_工装63');
    const rc = new THREE.Raycaster();
    L.push('=== 竖直射线（x −0.6245，z 每 1 mm）===');
    for (let z = 1.910; z <= 1.9321; z += 0.001) {
      rc.set(new THREE.Vector3(-0.6245, 2.30, z), new THREE.Vector3(0, -1, 0));
      const h = rc.intersectObject(beam, true);
      L.push('  z ' + f(z) + '  顶 ' + f(h.length ? h[0].point.y : null));
    }
    L.push('=== 水平射线（x −0.6245，从 z 1.9210 向 ±z，y 每 1 mm）===');
    for (let y = 2.015; y <= 2.0321; y += 0.001) {
      rc.set(new THREE.Vector3(-0.6245, y, 1.9210), new THREE.Vector3(0, 0, -1));
      const hr = rc.intersectObject(beam, true);
      rc.set(new THREE.Vector3(-0.6245, y, 1.9210), new THREE.Vector3(0, 0, 1));
      const hf = rc.intersectObject(beam, true);
      L.push('  y ' + f(y) + '  后壁 z ' + f(hr.length ? hr[0].point.z : null) + '   前壁 z ' + f(hf.length ? hf[0].point.z : null));
    }
    L.push('=== 从槽心往上（x −0.6245, z 1.9210）===');
    rc.set(new THREE.Vector3(-0.6245, 2.0, 1.9210), new THREE.Vector3(0, 1, 0));
    const hu = rc.intersectObject(beam, true);
    for (const h of hu.slice(0, 4)) L.push('  hit y ' + f(h.point.y) + ' 面法线 ' + h.face.normal.toArray().map(n => n.toFixed(2)).join(','));
    return L;
  });
  console.log(out.join('\n'));
  await b.close();
})();
