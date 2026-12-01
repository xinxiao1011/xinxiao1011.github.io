/* 第 155 轮 s：量流程盒在传送带二上的实际底高（与黑胶带顶面对比） */
const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'], protocolTimeout: 900000 });
  const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 700 });
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await new Promise(r => setTimeout(r, 800));
  const out = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, a = v.flowAction;
    a.trigger();
    let g = 0;
    while (a.active && a.stage < 9 && g < 60000) { a.update(1/60); g++; }
    for (let i = 0; i < 140; i++) a.update(1/60);
    const res = { stage: a.stage, seg: a.seg };
    // FlowAction 的盒子挂在 view 上的对象名
    const cands = [];
    v.scene.traverse(o => {
      if (!o.isMesh || !o.visible) return;
      const n = o.name || '';
      if (!/FLOW|BOX|盒/i.test(n)) return;
      const bb = new T.Box3().setFromObject(o);
      if (bb.min.y < 2.0 || bb.min.y > 2.2) return;
      if (Math.abs(bb.getCenter(new T.Vector3()).z + 2.17) > 0.6) return;
      cands.push([n, +bb.min.y.toFixed(4), +bb.max.y.toFixed(4)]);
    });
    res.boxes = cands.slice(0, 12);
    const belt = v.scene.getObjectByName('BLT_运输带_传送带二');
    const bb2 = belt ? new T.Box3().setFromObject(belt) : null;
    res.beltTop = bb2 ? +bb2.max.y.toFixed(4) : null;
    return res;
  });
  console.log(JSON.stringify(out, null, 1));
  await b.close();
})();
