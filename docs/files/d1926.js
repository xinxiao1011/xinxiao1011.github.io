const puppeteer = require('puppeteer-core'), path = require('path');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 900 });
  pg.on('pageerror', e => console.log('ERR>', e.message));
  await pg.goto('http://127.0.0.1:8123/tools/qa/stl_view.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__ready, { timeout: 180000 });
  const meta = await pg.evaluate(() => window.__info);
  console.log('size', meta.size.map(v => v.toFixed(1)).join(' x '), '| shells', meta.shells, '| tris', meta.tris);
  for (const v of ['iso', 'front', 'side', 'top']) {
    await pg.evaluate(n => window.__setView(n), v);
    await new Promise(r => setTimeout(r, 350));
    await pg.screenshot({ path: path.join(ROOT, `_checks/stlv_${v}.png`), clip: { x: 0, y: 0, width: 1200, height: 900 } });
  }
  console.log('shots ok');
  await b.close();
})();
