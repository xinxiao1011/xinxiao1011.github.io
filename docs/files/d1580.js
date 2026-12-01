/* 第 173 轮：在传送带二上打射线，看盒子底下真正的承托面到底在哪一层 */
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const OUT = 'tools/qa/_scratch/round173/';
fs.mkdirSync(OUT, { recursive: true });
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new',
    args: ['--no-sandbox', '--enable-gpu', '--use-gl=angle', '--use-angle=swiftshader', '--ignore-gpu-blocklist'], protocolTimeout: 900000 });
  const pg = await b.newPage(); await pg.setViewport({ width: 800, height: 600 });
  pg.on('pageerror', e => console.log('ERR ' + e.message));
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await wait(1200);
  const out = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE;
    const mm = x => +(x * 1000).toFixed(2);
    // 设备坐标 → 世界（DEVICE_RIG）
    const dev = (x, z) => new T.Vector3(x, 0, z).applyMatrix4(v.deviceRig.matrixWorld);
    const rc = new T.Raycaster();
    const probe = (dx, dz, tag) => {
      const o = dev(dx, dz); o.y = 3.0;
      rc.set(o, new T.Vector3(0, -1, 0));
      rc.far = 3;
      const hits = rc.intersectObjects(v.scene.children, true)
        .filter(h => h.object.visible)
        .map(h => ({ n: h.object.name || '(unnamed)', y: mm(h.point.y) }));
      // 去掉重复名（同一个件的多层三角形）
      const seen = new Map();
      for (const h of hits) if (!seen.has(h.n)) seen.set(h.n, h.y);
      return { tag, x: mm(o.x), z: mm(o.z), hits: [...seen.entries()].map(([n, y]) => n + '@' + y) };
    };
    const rows = [];
    // 盒心 / 盒四角（设备坐标，盒 110 见方）
    for (const [dx, dz, tag] of [
      [0.10, 2.171, 'box@outX'], [0.10, 2.116, 'box front edge'], [0.10, 2.226, 'box back edge'],
      [0.045, 2.171, 'box left'], [0.155, 2.171, 'box right'],
      [0.0119, 2.177, 'cam2'], [-0.404, 2.177, 'bridge line'],
      [-0.404, 2.30, 'chute mouth'], [-0.404, 2.45, 'chute mid'], [-0.404, 2.70, 'chute end'],
      [0.916, 0.760, 'belt1 ref'],
    ]) rows.push(probe(dx, dz, tag));
    return rows;
  });
  for (const r of out) console.log(r.tag.padEnd(16), '(', r.x, r.z, ')', r.hits.join(' | '));
  fs.writeFileSync(OUT + 'ray.json', JSON.stringify(out, null, 1));
  await b.close();
})();
