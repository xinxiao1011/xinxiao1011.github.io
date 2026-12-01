/* 第 172 轮：夹紧→提起 交接处（held9 打开那一帧）盒子有没有突跳 */
const puppeteer = require('puppeteer-core');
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
    const v = window.__twin, T = window.__THREE, fa = v.flowAction;
    const orig = fa.update.bind(fa); fa.update = () => {};
    fa.trigger();
    let n = 0;
    while (n < 60000) { orig(0.0333); n++; if (fa.stage === 8 && fa.seg >= 4) break; }
    const rows = []; let prev = null;
    while (n < 70000) {
      orig(0.0333); n++;
      if (fa.stage !== 8 || fa.seg > 6) break;
      const p = fa.box.position.clone();
      const d = prev ? p.distanceTo(prev) * 1000 : 0;
      rows.push({ seg: fa.seg, t: +fa.elapsed.toFixed(3), held: fa.held9, y: +(p.y * 1000).toFixed(2), z: +(p.z * 1000).toFixed(2), d: +d.toFixed(2) });
      prev = p;
    }
    const i = rows.findIndex(r => r.held);
    return { around: rows.slice(Math.max(0, i - 3), i + 4), maxD: Math.max(...rows.map(r => r.d)), maxDAt: rows.reduce((a, r) => r.d > a.d ? r : a, rows[0]) };
  });
  console.log(JSON.stringify(out, null, 1));
  await b.close();
})();
