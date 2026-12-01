const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 120000, args: ['--enable-gpu','--use-angle=d3d11','--no-sandbox'] });
  const pg = await b.newPage();
  pg.on('console', m => console.log('[' + m.type() + ']', m.text()));
  pg.on('pageerror', e => console.log('[pageerror]', e.message, '\n', (e.stack || '').split('\n').slice(0, 6).join('\n')));
  pg.on('requestfailed', r => console.log('[reqfail]', r.url(), r.failure() && r.failure().errorText));
  await pg.goto('http://127.0.0.1:8137/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await new Promise(r => setTimeout(r, 25000));
  const st = await pg.evaluate(() => ({ ready: !!(window.__twin && window.__twin.ready), hasIR: !!(window.__twin && window.__twin.irSensors) }));
  console.log('STATE', JSON.stringify(st));
  await b.close();
})();
