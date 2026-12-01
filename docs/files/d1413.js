/* 第 155 轮 m：向下打射线，直接量两条传送带「真正被踩到的表面高度」（含落盒点） */
const puppeteer = require('puppeteer-core');

(async () => {
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new',
    args: ['--no-sandbox', '--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'],
    protocolTimeout: 900000,
  });
  const pg = await b.newPage();
  await pg.setViewport({ width: 800, height: 600 });
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await new Promise(r => setTimeout(r, 600));

  const out = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, rig = v.deviceRig;
    const R = n => +n.toFixed(4);
    const rc = new T.Raycaster();
    const toW = (x, y, z) => { const p = new T.Vector3(x, y, z); return rig ? rig.localToWorld(p) : p; };
    const hitAt = (name, x, z, yTop) => {
      const o = v.scene.getObjectByName(name);
      const from = toW(x, yTop, z), to = toW(x, 1.0, z);
      const dir = to.clone().sub(from).normalize();
      rc.set(from, dir);
      const hit = rc.intersectObject(o, false)[0];
      return hit ? R(toW(0, 0, 0).y + hit.point.y) : null;
    };
    const scan = (name, axis, fixed, from, to, step, yTop) => {
      const arr = [];
      for (let s = from; s <= to + 1e-6; s += step) {
        const x = axis === 'x' ? s : fixed, z = axis === 'z' ? s : fixed;
        const y = hitAt(name, x, z, yTop);
        arr.push([R(s), y]);
      }
      return arr;
    };
    return {
      // 台面04：沿 x 横扫（中段 z=0.75）
      a04_x: scan('工作台_台面04', 'x', 0.75, 0.60, 1.24, 0.01, 2.6),
      // 台面04：沿 z 纵扫（带中线 x=0.914）
      a04_z: scan('工作台_台面04', 'z', 0.9144, -0.20, 1.70, 0.10, 2.6),
      // 台面09：沿 z 横扫（中段 x=0.245 落盒点）
      b09_z: scan('工作台_台面09', 'z', 0.245, 2.05, 2.30, 0.008, 2.6),
      // 台面09：沿 x 纵扫（带中线 z=2.177）
      b09_x: scan('工作台_台面09', 'x', 2.177, -1.35, 0.55, 0.10, 2.6),
    };
  });

  const show = (k) => { console.log('===', k); out[k].forEach(p => console.log('  ' + p[0] + ' → ' + p[1])); };
  show('a04_x'); show('a04_z'); show('b09_z'); show('b09_x');
  await b.close();
})();
