/* 第 157 轮 d：从上方打射线，看那两三块板各自属于哪个对象/批次 */
const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'], protocolTimeout: 900000 });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await new Promise(r => setTimeout(r, 1200));
  const out = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE;
    const R = n => +n.toFixed(4);
    const rc = new T.Raycaster();
    const down = new T.Vector3(0, -1, 0);
    const res = [];
    for (let x = 0.95; x <= 2.30; x += 0.05) {
      const o = new T.Vector3(x, 3.2, 0.10);
      rc.set(o, down);
      const hits = rc.intersectObject(v.scene, true).filter(h => h.object.visible && h.object.isMesh);
      if (!hits.length) { res.push([R(x), null]); continue; }
      const h = hits[0];
      res.push([R(x), R(h.point.y), h.object.name, h.object.userData && h.object.userData.cn || '', h.object.material && h.object.material.name]);
    }
    // 顺便列出该区域里被藏起来的原始件
    const hidden = [];
    v.scene.traverse(o => {
      if (!o.isMesh || o.visible) return;
      const nm = o.name || '';
      if (!/台|工装/.test(nm)) return;
      hidden.push(nm);
    });
    return { res, hidden: hidden.slice(0, 40) };
  });
  out.res.forEach(r => console.log(r.join(' | ')));
  console.log('--- hidden meshes ---');
  console.log(out.hidden.join('\n'));
  await b.close();
})();
