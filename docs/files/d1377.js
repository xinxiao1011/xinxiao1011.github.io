/* 第 152 轮 · 动画期抖动检测：连续截屏（35 ms 一张），交给 Python 统计亮度 */
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const OUT = 'tools/qa/_scratch/round152/jitter/';
const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new',
    args: ['--no-sandbox', '--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'],
    protocolTimeout: 900000,
  });
  const pg = await b.newPage();
  await pg.setViewport({ width: 1366, height: 768 });
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await sleep(2500);

  const clip = { x: 560, y: 300, width: 240, height: 180 };
  await pg.screenshot({ path: OUT + 'f00_still.png', clip });
  await pg.click('#rail-left');
  for (let i = 0; i < 12; i++) {
    await sleep(40);
    await pg.screenshot({ path: OUT + 'f' + String(i + 1).padStart(2, '0') + '.png', clip });
  }
  await sleep(600);
  await pg.screenshot({ path: OUT + 'f99_end.png', clip });
  console.log('done');
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
