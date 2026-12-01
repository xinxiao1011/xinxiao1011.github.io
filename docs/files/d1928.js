const puppeteer = require('puppeteer-core'), path = require('path');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 900 });
  pg.on('pageerror', e => console.log('ERR>', e.message));
  await pg.goto('http://127.0.0.1:8123/tools/qa/stl_view.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__ready, { timeout: 180000 });
  // 腕部：中心 (137, 1775, 600)，半宽 160
  const jobs = [
    [137, 1775, 600, 170, 'side', 'wrist_side'],
    [137, 1775, 600, 170, 'iso', 'wrist_iso'],
    [137, 1285, 193, 200, 'side', 'j2_side'],
    [137, 1732, 193, 200, 'side', 'elbow_side'],
  ];
  for (const [cx, cy, cz, half, dir, tag] of jobs) {
    await pg.evaluate((a, b2, c, d, e) => window.__zoom(a, b2, c, d, e), cx, cy, cz, half, dir);
    await new Promise(r => setTimeout(r, 350));
    await pg.screenshot({ path: path.join(ROOT, `_checks/stlz_${tag}.png`), clip: { x: 0, y: 0, width: 1200, height: 900 } });
    console.log('shot', tag);
  }
  await b.close();
})();
