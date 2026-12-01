const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 300000,
    args: ['--enable-gpu', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1180, height: 1500 });
  await pg.goto('file:///C:/Users/MECHREVO/Desktop/%E6%95%B0%E5%AD%97%E5%AD%AA%E7%94%9F%E6%96%87%E4%BB%B6%E5%A4%B9/%E6%B5%81%E7%A8%8B%E6%80%BB%E8%A7%88.html', { waitUntil: 'load' });
  await new Promise(r => setTimeout(r, 700));
  await pg.screenshot({ path: 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin/_checks/flow_html_top.png' });
  await pg.evaluate(() => window.scrollTo(0, 1500));
  await new Promise(r => setTimeout(r, 400));
  await pg.screenshot({ path: 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin/_checks/flow_html_mid.png' });
  console.log('ok');
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
