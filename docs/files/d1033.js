/* 三根气缸 + 三只传感器周围的空间取证（第 95 轮：加蓝色支架前） */
const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 900000, args: ['--no-sandbox','--use-angle=d3d11','--enable-gpu'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 800 });
  await pg.goto('http://127.0.0.1:8137/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 1200));
  const out = await pg.evaluate(() => {
    const v = window.__twin, THREE = window.__THREE, L = [];
    const f = n => n.toFixed(4);
    const bbOf = o => new THREE.Box3().setFromObject(o);
    L.push('=== 区域 x −1.00~−0.28 / y 1.86~2.14 / z 1.78~2.16 内的件 ===');
    const rows = [];
    v.root.traverse(o => {
      if (!o.isMesh || !o.geometry) return;
      const bb = bbOf(o);
      if (bb.max.x < -1.02 || bb.min.x > -0.26) return;
      if (bb.max.y < 1.84 || bb.min.y > 2.16) return;
      if (bb.max.z < 1.76 || bb.min.z > 2.18) return;
      rows.push({ n: o.name || '?', bb });
    });
    rows.sort((a, c) => c.bb.max.y - a.bb.max.y);
    for (const r of rows.slice(0, 80)) {
      L.push('  ' + r.n.padEnd(26) + ' x ' + f(r.bb.min.x) + '~' + f(r.bb.max.x) + '  y ' + f(r.bb.min.y) + '~' + f(r.bb.max.y) + '  z ' + f(r.bb.min.z) + '~' + f(r.bb.max.z));
    }
    L.push('=== 横梁 工装63 下沿以下有什么（x −0.85, z 1.92 向下射线）===');
    const rc = new THREE.Raycaster();
    rc.set(new THREE.Vector3(-0.85, 2.20, 1.9205), new THREE.Vector3(0, -1, 0));
    const hs = rc.intersectObject(v.root, true);
    for (const h of hs.slice(0, 6)) L.push('  hit y ' + f(h.point.y) + '  ' + (h.object.name || '?'));
    return L;
  });
  console.log(out.join('\n'));
  await b.close();
})();
