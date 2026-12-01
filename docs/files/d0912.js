const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox', '--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
  const pg = await b.newPage();
  const errs = [];
  pg.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  pg.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text().slice(0, 200)); });
  await pg.setViewport({ width: 1280, height: 800, deviceScaleFactor: 1 });
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 2500));
  const info = await pg.evaluate(() => ({ parts: window.__twin.parts ? window.__twin.parts.length : null, hasArm: !!window.__twin.unloadArm }));
  await pg.screenshot({ path: 'tools/qa/_scratch/round140/live140.png' });
  console.log(JSON.stringify({ info, errs }));
  await b.close();
})();
