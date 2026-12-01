/* 第 162 轮 e：捕获页面加载错误，定位 #paintHotPlate 是否抛异常 */
const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'], protocolTimeout: 900000 });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
  pg.on('console', m => { if (m.type() === 'error' || m.text().includes('Twin') || m.text().includes('Error') || m.text().includes('error')) console.log('[' + m.type() + '] ' + m.text()); });
  pg.on('pageerror', e => console.log('[PAGEERROR] ' + e.message + '\n' + (e.stack || '')));
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  try {
    await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 60000 });
    console.log('READY ok');
    const r = await pg.evaluate(() => ({ ready: window.__twin.ready, has: !!(window.__twin.scene.getObjectByName('加热台_机身')) }));
    console.log('EVAL', JSON.stringify(r));
  } catch (e) {
    console.log('WAIT_FAIL: ' + e.message);
  }
  await b.close();
})();
