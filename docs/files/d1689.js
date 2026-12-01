const puppeteer = require('puppeteer-core');
const path = require('path'); const fs = require('fs');
const ROOT = process.cwd();
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', args: ['--no-sandbox', '--allow-file-access-from-files'], protocolTimeout: 300000 });
  const pg = await b.newPage();
  await pg.setViewport({ width: 1560, height: 1200, deviceScaleFactor: 2 });
  const f = path.join(ROOT, 'tools/qa/_scratch/round142/sheet142.html');
  await pg.goto('file:///' + f.replace(/\\/g, '/'), { waitUntil: 'load' });
  await new Promise(r => setTimeout(r, 900));
  const h = await pg.evaluate(() => document.body.scrollHeight);
  await pg.setViewport({ width: 1560, height: h, deviceScaleFactor: 2 });
  await new Promise(r => setTimeout(r, 400));
  await pg.screenshot({ path: path.join(ROOT, '_checks/sheet142.png') });
  console.log('sheet142.png  ' + (fs.statSync(path.join(ROOT, '_checks/sheet142.png')).size / 1024 | 0) + ' KB  h=' + h);
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
