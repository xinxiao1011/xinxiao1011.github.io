/* 横梁（工装63）顶面剖面 + 三根气缸轴线（z 1.80 处扫） */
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
    const down = new THREE.Vector3(0, -1, 0);
    const topAt = (obj, x, z) => { rc.set(new THREE.Vector3(x, 2.30, z), down); const h = rc.intersectObject(obj, true); return h.length ? h[0].point.y : null; };
    L.push('=== 横梁顶面剖面（x −0.86，z 每 1.5 mm，从后往前）===');
    for (let z = 1.890; z <= 1.9521; z += 0.0015) {
      L.push('  z ' + f(z) + '  顶 ' + f(topAt(beam, -0.86, z)));
    }
    L.push('=== 三根气缸：z 1.80 横向扫描（找轴线与直径）===');
    for (const [nm, x0, x1] of [['cyl32', -0.925, -0.850], ['cyl31', -0.665, -0.585], ['cyl33', -0.435, -0.355]]) {
      let lo = null, hi = null, bot = null, top = null;
      for (let x = x0; x <= x1; x += 0.001) {
        const o = v.root.getObjectByName(nm === 'cyl32' ? '工作台_工装32' : nm === 'cyl31' ? '工作台_工装31' : '工作台_工装33');
        const t = topAt(o, x, 1.80);
        if (t !== null) { if (lo === null) lo = x; hi = x; if (top === null) top = t; }
      }
      L.push('  ' + nm + '  x ' + f(lo) + '~' + f(hi) + '  中点 ' + f(lo !== null ? (lo + hi) / 2 : null) + '  宽 ' + f(lo !== null ? hi - lo : null) + '  顶 ' + f(top));
    }
    L.push('=== 传感器夹块与横梁顶面 ===');
    const s = v.irSensors[1];
    const bb = new THREE.Box3().setFromObject(s.meshes.blue);
    L.push('  中间那只蓝色夹块 bbox x ' + f(bb.min.x) + '~' + f(bb.max.x) + ' y ' + f(bb.min.y) + '~' + f(bb.max.y) + ' z ' + f(bb.min.z) + '~' + f(bb.max.z));
    L.push('=== 横梁在各 z 的最高点（看两道轨）===');
    for (let z = 1.897; z <= 1.9441; z += 0.003) {
      L.push('  z ' + f(z) + ' 顶 ' + f(topAt(beam, -0.86, z)));
    }
    return L;
  });
  console.log(out.join('\n'));
  await b.close();
})();
