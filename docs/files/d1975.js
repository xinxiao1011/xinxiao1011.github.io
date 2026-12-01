/* 第 171 轮：流程七逐段追踪盒盖位置（找「扣上后又跑回盖子台」的那一帧） */
const puppeteer = require('puppeteer-core');
const wait = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new',
    args: ['--no-sandbox', '--enable-gpu', '--use-gl=angle', '--use-angle=swiftshader', '--ignore-gpu-blocklist'],
    protocolTimeout: 900000,
  });
  const pg = await b.newPage();
  await pg.setViewport({ width: 900, height: 700 });
  pg.on('pageerror', e => console.log('ERR ' + e.message));
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await wait(1200);

  const out = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, fa = v.flowAction;
    const orig = fa.update.bind(fa);
    fa.update = () => {};
    const L = [];
    const f = (x, n = 4) => +(+x).toFixed(n);
    const lidInfo = () => {
      if (!fa.lid || !fa.lid.children.length) return '空';
      const m = fa.lid.children[0];
      m.updateMatrixWorld(true);
      const bb = new T.Box3().setFromObject(m);
      const c = bb.getCenter(new T.Vector3());
      return `pos(${f(fa.lid.position.x)},${f(fa.lid.position.y)},${f(fa.lid.position.z)}) 世界心(${f(c.x)},${f(c.y)},${f(c.z)}) 尺寸(${f((bb.max.x - bb.min.x) * 1000, 1)}×${f((bb.max.y - bb.min.y) * 1000, 1)}×${f((bb.max.z - bb.min.z) * 1000, 1)})mm`;
    };
    fa.trigger();
    let n = 0, lastSeg = -1;
    while (n < 40000) {
      orig(0.0333); n++;
      if (fa.stage < 6) continue;
      if (fa.seg !== lastSeg) {
        lastSeg = fa.seg;
        L.push(`seg${fa.seg} t=${f(fa.elapsed, 2)} heldLid=${fa.heldLid} vis=${fa.lid.visible} ${lidInfo()}`);
      }
      if (fa.stage > 6 || !fa.active) break;
      if (fa.stage === 6 && fa.seg >= 15) break;
    }
    return L.join('\n');
  });
  console.log(out);
  await b.close();
})();
