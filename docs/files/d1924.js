const puppeteer = require('puppeteer-core'), fs = require('fs');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 900 });
  await pg.goto('http://127.0.0.1:8123/tools/qa/stl_view.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 500));
  const d = await pg.evaluate(() => {
    const cv = document.querySelector('canvas');
    return cv.toDataURL('image/png');
  });
  fs.writeFileSync('C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin/_checks/stlv_dataurl.png', Buffer.from(d.split(',')[1], 'base64'));
  console.log('len', d.length);
  await b.close();
})();
