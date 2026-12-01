/* 第 153 轮 · 全场景中与成品桥同尺寸（0.505×0.387×0.191）的件，确认没有第二组 */
const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new',
    args: ['--no-sandbox', '--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'],
    protocolTimeout: 900000,
  });
  const pg = await b.newPage();
  await pg.setViewport({ width: 1280, height: 800 });
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await new Promise(r => setTimeout(r, 1500));
  const rows = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE;
    const out = [];
    v.scene.traverse(o => {
      if (!o.isMesh || !o.geometry) return;
      const bb = new T.Box3().setFromObject(o);
      if (!isFinite(bb.min.x)) return;
      const s = bb.getSize(new T.Vector3());
      if (Math.abs(s.x - 0.505) < 0.012 && Math.abs(s.y - 0.387) < 0.012 && Math.abs(s.z - 0.191) < 0.012) {
        out.push({ name: o.name, visible: o.visible, mat: o.material && o.material.name,
          c: bb.getCenter(new T.Vector3()).toArray().map(n => +n.toFixed(3)) });
      }
    });
    return out;
  });
  console.log(JSON.stringify(rows, null, 1));
  await b.close();
})();
