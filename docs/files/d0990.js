const puppeteer = require('puppeteer-core');
const fs = require('fs');
const path = require('path');
const exe = ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe'].find(p => fs.existsSync(p));
(async () => {
  const browser = await puppeteer.launch({
    executablePath: exe, headless: 'new',
    args: ['--use-angle=d3d11', '--enable-unsafe-swiftshader', '--no-sandbox', '--window-size=1280,900'],
  });
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 900 });
  page.on('console', m => console.log('[' + m.type() + ']', m.text()));
  page.on('pageerror', e => console.log('[pageerror]', e.message, '\n', e.stack));
  page.on('requestfailed', r => console.log('[reqfail]', r.url(), r.failure() && r.failure().errorText));
  page.on('response', r => { if (r.status() >= 400) console.log('[http ' + r.status() + ']', r.url()); });
  await page.goto('http://127.0.0.1:8123/index.html', { waitUntil: 'networkidle2', timeout: 120000 });
  await new Promise(r => setTimeout(r, 9000));
  const st = await page.evaluate(() => {
    const v = window.__twin;
    return {
      loaded: !!(v && v.meshes),
      cupSeat: v ? (v.cupSeatScene === undefined ? 'undefined' : v.cupSeatScene === null ? 'null' : 'object') : 'no-viewer',
      cupSeated: v && v.cupSeated ? v.cupSeated.children.length : null,
      parts: window.__parts ? window.__parts.length : null,
    };
  });
  console.log('STATE', JSON.stringify(st));
  await browser.close();
})();
