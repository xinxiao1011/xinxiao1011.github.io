const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'], protocolTimeout: 900000 });
  const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 700 });
  const logs = [];
  pg.on('console', m => { const t = m.text(); if (t.includes('[Twin]')) logs.push(t); });
  const errs = [];
  pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await new Promise(r => setTimeout(r, 2200));
  console.log(logs.filter(l => l.includes('柜体') || l.includes('装配完成')).join('\n'));
  console.log('errs', JSON.stringify(errs));
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
