/* 第 154 轮 · 找无遮挡机位：绕滑桥一圈做射线检测，挑出第一命中就是滑桥本身的方向 */
const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new',
    args: ['--no-sandbox', '--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'],
    protocolTimeout: 900000,
  });
  const pg = await b.newPage();
  await pg.setViewport({ width: 1600, height: 900 });
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await new Promise(r => setTimeout(r, 1600));

  const res = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE;
    const m53 = v.scene.getObjectByName('工作台_工装53');
    const m54 = v.scene.getObjectByName('工作台_工装54');
    const bb = new T.Box3().setFromObject(m53).union(new T.Box3().setFromObject(m54));
    const c = bb.getCenter(new T.Vector3());
    const sz = bb.getSize(new T.Vector3());
    const targets = [];
    // 目标点：两片板各自中心 + 两片之间
    const b1 = new T.Box3().setFromObject(m53).getCenter(new T.Vector3());
    const b2 = new T.Box3().setFromObject(m54).getCenter(new T.Vector3());
    targets.push(b1, b2);
    const rc = new T.Raycaster();
    const occluders = v.meshes.filter(o => o.visible && o !== m53 && o !== m54);
    const hit = (from, to) => {
      const d = to.clone().sub(from).normalize();
      rc.set(from, d);
      const hits = rc.intersectObjects(occluders, false);
      const dist = from.distanceTo(to);
      return hits.length && hits[0].distance < dist - 0.02 ? hits[0].object.name : null;
    };
    const rows = [];
    for (const ax of [-1, -0.6, 0, 0.6, 1]) {
      for (const az of [-1, -0.4, 0.2, 0.8, 1.2]) {
        for (const ay of [0.15, 0.45, 0.85]) {
          const dir = new T.Vector3(ax, ay, az).normalize();
          const dist = 1.35;
          const from = c.clone().addScaledVector(dir, dist);
          let blocked = null;
          for (const t of targets) { const h = hit(from, t); if (h) { blocked = h; break; } }
          if (!blocked) rows.push({ dir: [ax, ay, az], from: from.toArray().map(n => +n.toFixed(3)) });
        }
      }
    }
    return { center: c.toArray().map(n => +n.toFixed(3)), size: sz.toArray().map(n => +n.toFixed(3)), clear: rows.slice(0, 14), total: rows.length };
  });
  console.log(JSON.stringify(res, null, 1));
  await b.close();
})();
