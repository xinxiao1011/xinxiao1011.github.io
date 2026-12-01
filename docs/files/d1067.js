/* 横梁顶面剖面 + 气缸与横梁的贴合关系（z = 1.92 横切） */
const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 600000, args: ['--no-sandbox','--use-angle=d3d11','--enable-gpu'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 600 });
  await pg.goto('http://127.0.0.1:8137/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 900));
  const out = await pg.evaluate(() => {
    const v = window.__twin, THREE = window.__THREE, L = [];
    const f = n => (typeof n === 'number' ? n.toFixed(4) : '  miss');
    const beam = v.root.getObjectByName('工作台_工装63');
    const cyls = ['工作台_工装32', '工作台_工装31', '工作台_工装33'].map(n => v.root.getObjectByName(n));
    const rc = new THREE.Raycaster();
    const down = new THREE.Vector3(0, -1, 0), up = new THREE.Vector3(0, 1, 0);
    const topOf = (obj, x, z) => { rc.set(new THREE.Vector3(x, 2.20, z), down); const h = rc.intersectObject(obj, true); return h.length ? h[0].point.y : null; };
    const botOf = (obj, x, z) => { rc.set(new THREE.Vector3(x, 1.99, z), up); const h = rc.intersectObject(obj, true); return h.length ? h[0].point.y : null; };
    L.push('x        beam顶   气缸底(向上射)  气缸顶');
    for (let x = -0.95; x <= -0.33; x += 0.02) {
      const xs = +x.toFixed(4);
      let cy = null, cyTop = null;
      for (const c of cyls) { const bt = botOf(c, xs, 1.92); if (bt !== null) { cy = bt; cyTop = topOf(c, xs, 1.92); } }
      L.push(f(xs).padStart(7) + ' ' + f(topOf(beam, xs, 1.92)).padStart(9) + '   ' + f(cy).padStart(10) + '     ' + f(cyTop).padStart(9));
    }
    L.push('=== 单一气缸 32 的横截面（x 每 4 mm，z 1.80 / 1.92 / 2.00）===');
    for (const z of [1.80, 1.92, 2.00]) {
      L.push('-- z ' + z);
      for (let x = -0.918; x <= -0.858; x += 0.004) {
        L.push('   x ' + f(x) + ' 底 ' + f(botOf(cyls[0], x, z)) + ' 顶 ' + f(topOf(cyls[0], x, z)));
      }
    }
    return L;
  });
  console.log(out.join('\n'));
  await b.close();
})();
